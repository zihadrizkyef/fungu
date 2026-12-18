/**
 * Sisi node modul qwen-cli: mencari binary `qwen` milik user, men-spawn proses ACP
 * `node <cli-entry.js> --acp` dan menyambungkan stdio-nya ke `AcpClient`. Tidak pernah
 * membaca berkas auth Qwen (`~/.qwen/*`), tidak memasang apa pun, tidak menulis konfigurasi
 * Qwen. Dipakai `qwen-cli-service` di Host (Q6) dan runtime engine `qwen-cli` (Q7).
 *
 * Beda dengan resolver opencode (`shared/opencode/node.ts`, tabel "Beda opencode vs Qwen"
 * di docs/fungu/qwen-cli-tasks.md): shim npm opencode menunjuk `.exe` yang bisa di-spawn
 * langsung, sedangkan shim `qwen.cmd` menunjuk **file JS** (`cli-entry.js`) yang harus
 * dijalankan lewat node — `spawn('qwen')` tanpa shell di Windows = ENOENT (probe Q0).
 * Shim installer standalone malah dua tingkat (forwarder `call "<shim>.cmd" %*` lalu shim
 * dalam bervariabel `%ROOT%` + `node.exe` bundle), jadi resolver mengekspansi variabel shim
 * dan mengikuti forwarder. Karena itu resolver di sini mengembalikan pasangan
 * `{command, args}` (bukan satu path) dan regex target shim menarget `.js`; logikanya tidak
 * identik dengan opencode sehingga tidak diangkat ke helper bersama (keputusan Q5, tercatat
 * di papan kerja).
 */
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join, normalize, sep } from "node:path";
import { AcpClient, AcpRpcError, type AcpClientOptions } from "../acp/index.js";
import {
  QWEN_ACP_INITIALIZE_PARAMS,
  QWEN_AUTH_ERROR_CODE,
  QWEN_CLI_BINARY_ENV,
  type QwenModelList,
  type QwenStatus,
} from "./contract.js";
import { selectQwenEffortLevels, selectQwenModels, toQwenModelList } from "./models.js";
import { parseQwenVersion } from "./policy.js";

const COMMAND_TIMEOUT_MS = 15_000;
const MODEL_LIST_TIMEOUT_MS = 30_000;
const STDERR_LIMIT = 2_000;

/** Pasangan spawn proses qwen: `command` plus args awal sebelum subcommand (`--acp`/`--version`). */
export interface QwenCommand {
  readonly command: string;
  readonly args: readonly string[];
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function pathDirs(env: NodeJS.ProcessEnv): string[] {
  // Windows menyimpan variabelnya sebagai `Path`; nama dicocokkan case-insensitive.
  const key = Object.keys(env).find((name) => name.toUpperCase() === "PATH");
  return (key ? (env[key] ?? "") : "").split(delimiter).filter((dir) => dir !== "");
}

/**
 * Resolver executable `node` untuk menjalankan cli-entry.js, meniru perilaku cmd-shim:
 * `node.exe` di sebelah shim (`%dp0%\node.exe`) menang, lalu PATH, terakhir nama polos
 * "node" (diresolve CreateProcess saat spawn).
 *
 * Invariant: sengaja TIDAK memakai `process.execPath` — di main Electron nilainya
 * electron.exe, dan spawn dengan arg file JS akan membuka instance aplikasi kedua
 * (butuh ELECTRON_RUN_AS_NODE). `node` dari PATH adalah node yang sama yang dipakai
 * shim `qwen.cmd` milik user.
 */
async function resolveNodeExecutable(
  env: NodeJS.ProcessEnv,
  shimDir: string | null,
  platform: NodeJS.Platform,
): Promise<string> {
  const exeName = platform === "win32" ? "node.exe" : "node";
  if (shimDir) {
    const besideShim = join(shimDir, exeName);
    if (await exists(besideShim)) return besideShim;
  }
  for (const dir of pathDirs(env)) {
    const candidate = join(dir, exeName);
    if (await exists(candidate)) return candidate;
  }
  return "node";
}

/**
 * Mencari cara menjalankan `qwen`. Windows: shim npm `qwen.cmd` tidak bisa di-spawn tanpa
 * shell (ENOENT), jadi shim-nya di-parse (fallback: lokasi konvensional
 * `node_modules/@qwen-code/qwen-code/cli-entry.js` di sebelahnya) dan dijalankan lewat
 * node; shim installer standalone diikuti lewat forwarder-nya (lihat `readShimSpawn`).
 * macOS/Linux: bin `qwen` dari PATH bisa di-spawn langsung. `FUNGU_QWEN_BIN` meng-override
 * semua: file `.js` dijalankan lewat node, selain itu dianggap executable langsung.
 * `null` = tidak terpasang.
 */
export async function resolveQwenCommand(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): Promise<QwenCommand | null> {
  const override = env[QWEN_CLI_BINARY_ENV]?.trim();
  if (override) {
    if (!(await exists(override))) return null;
    if (override.toLowerCase().endsWith(".js")) {
      return { command: await resolveNodeExecutable(env, null, platform), args: [override] };
    }
    return { command: override, args: [] };
  }
  for (const dir of pathDirs(env)) {
    if (platform !== "win32") {
      const bin = join(dir, "qwen");
      if (await exists(bin)) return { command: bin, args: [] };
      continue;
    }
    const exe = join(dir, "qwen.exe");
    if (await exists(exe)) return { command: exe, args: [] };
    const shim = join(dir, "qwen.cmd");
    if (!(await exists(shim))) continue;
    const fromShim = await readShimSpawn(shim, dir, 0);
    if (fromShim && (await exists(fromShim.entry))) {
      // node.exe bundle shim standalone menang (versi yang diuji vendor qwen);
      // selain itu pola cmd-shim: node sebelah shim, lalu PATH, lalu nama polos.
      const bundled = fromShim.nodeExe;
      const command =
        bundled !== null && (await exists(bundled))
          ? bundled
          : await resolveNodeExecutable(env, dir, platform);
      return { command, args: [fromShim.entry] };
    }
    const conventional = join(dir, "node_modules", "@qwen-code", "qwen-code", "cli-entry.js");
    if (await exists(conventional)) {
      return { command: await resolveNodeExecutable(env, dir, platform), args: [conventional] };
    }
  }
  return null;
}

const SHIM_FORWARD_MAX = 2;

/** Hasil baca shim: file JS tujuan spawn plus `node.exe` yang dipin shim (bila disebut). */
interface ShimSpawn {
  readonly entry: string;
  readonly nodeExe: string | null;
}

/**
 * Ekspander variabel per file shim, meniru cmd.exe: `%~dp0`/`%dp0%` = folder shim (berakhir
 * separator), `%VAR%` dari baris `set "VAR=..."` sebelumnya (nama case-insensitive).
 */
function createShimExpander(text: string, shimDir: string): (value: string) => string {
  const dp0 = shimDir.endsWith(sep) ? shimDir : shimDir + sep;
  const vars = new Map<string, string>();
  const expand = (value: string): string => {
    let out = value.replace(/%~?dp0%?/gi, dp0);
    for (let pass = 0; pass < 4; pass += 1) {
      const next = out.replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (whole: string, name: string) => {
        return vars.get(name.toUpperCase()) ?? whole;
      });
      if (next === out) return out;
      out = next;
    }
    return out;
  };
  for (const line of text.split(/\r?\n/)) {
    const quoted = /^\s*set\s+"([^=]+)=([^"]*)"\s*$/i.exec(line);
    const plain = quoted ?? /^\s*set\s+([A-Za-z_][A-Za-z0-9_]*)=(\S*)\s*$/i.exec(line);
    const name = plain?.[1];
    const value = plain?.[2];
    if (name !== undefined && value !== undefined) {
      vars.set(name.trim().toUpperCase(), expand(value));
    }
  }
  return expand;
}

/** Separator dinormalkan ke host supaya path fixture tes lintas-OS tetap resolve. */
function toHostPath(value: string): string {
  return normalize(value.replace(/[\\/]+/g, sep));
}

/** Path berkutip pertama berekstensi `ext` yang setelah ekspansi bersifat absolut. */
function firstQuotedPath(
  text: string,
  ext: string,
  expand: (value: string) => string,
): string | null {
  const quoted = /"([^"]+)"/g;
  for (let match = quoted.exec(text); match !== null; match = quoted.exec(text)) {
    const token = match[1];
    if (token === undefined || !token.toLowerCase().endsWith(ext)) continue;
    const path = toHostPath(expand(token));
    if (isAbsolute(path)) return path;
  }
  return null;
}

/**
 * Target forwarder shim installer standalone: `call "<shim lain>.cmd" %*` (atau baris polos
 * `"<shim lain>.cmd" %*`), supaya shim dalam yang memuat target `.js` ikut terbaca.
 */
function readShimForward(text: string, expand: (value: string) => string): string | null {
  const match =
    /call\s+"([^"]+?\.(?:cmd|bat))"/i.exec(text) ??
    /^\s*"([^"]+?\.(?:cmd|bat))"\s+%\*/im.exec(text);
  const target = match?.[1];
  if (target === undefined) return null;
  const path = toHostPath(expand(target));
  return isAbsolute(path) ? path : null;
}

/**
 * Membaca shim `qwen.cmd` menjadi pasangan spawn. Format dikenali (diverifikasi terhadap
 * shim nyata, 2026-12-18):
 * - shim npm (cmd-shim): `"%_prog%"  "%dp0%\node_modules\@qwen-code\qwen-code\cli-entry.js" %*`
 *   dengan `%dp0%\node.exe` opsional di cabang `IF EXIST`;
 * - shim installer standalone: shim luar forwarder `call "<shim dalam>.cmd" %*` (diikuti,
 *   maks `SHIM_FORWARD_MAX` tingkat), shim dalam `set "ROOT=%~dp0.."` lalu
 *   `"%ROOT%\node\node.exe" "%ROOT%\lib\cli-entry.js" %*`.
 * Target entry `.js` (resolver opencode menarget `.exe`); `node.exe` di `IF EXIST` shim npm
 * tidak ikut cocok sebagai entry karena ekstensinya bukan `.js`.
 */
async function readShimSpawn(shim: string, dir: string, depth: number): Promise<ShimSpawn | null> {
  let text: string;
  try {
    text = await readFile(shim, "utf8");
  } catch {
    return null;
  }
  const expand = createShimExpander(text, dir);
  const entry = firstQuotedPath(text, ".js", expand);
  if (entry) return { entry, nodeExe: firstQuotedPath(text, ".exe", expand) };
  if (depth >= SHIM_FORWARD_MAX) return null;
  const target = readShimForward(text, expand);
  if (target === null || !(await exists(target))) return null;
  return readShimSpawn(target, dirname(target), depth + 1);
}

/**
 * Mematikan seluruh process tree. Di Windows qwen menjalankan tool shell sebagai anak
 * proses, jadi `taskkill /T /F`; di macOS/Linux SIGTERM ke anak langsung cukup.
 */
function killTree(child: ChildProcess): void {
  const pid = child.pid;
  if (!pid || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/T", "/F", "/PID", String(pid)], { windowsHide: true, stdio: "ignore" });
    return;
  }
  try {
    child.kill("SIGTERM");
  } catch {
    // already exited
  }
}

const liveProcesses = new Set<ChildProcess>();
let exitHookRegistered = false;

/** Satu listener `exit` untuk semua proses supaya anak `qwen` tidak outlive host. */
function trackProcess(child: ChildProcess): void {
  liveProcesses.add(child);
  child.once("close", () => liveProcesses.delete(child));
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once("exit", () => {
    for (const live of liveProcesses) killTree(live);
  });
}

/** Dilempar saat `qwen` tidak ditemukan/tidak bisa dijalankan; caller memetakan ke `notInstalled`. */
export class QwenNotInstalledError extends Error {
  constructor() {
    super("qwen is not installed (command not found)");
    this.name = "QwenNotInstalledError";
  }
}

export interface QwenAcpProcess {
  readonly client: AcpClient;
  /** Selesai dengan deskripsi exit saat proses berakhir (`error` = non-zero/crash). */
  readonly exited: Promise<{ error: string | null }>;
  readonly alive: boolean;
  kill(): void;
}

export interface SpawnQwenAcpOptions {
  cwd: string;
  env?: NodeJS.ProcessEnv;
  /** Pasangan spawn eksplisit (tes); default = `resolveQwenCommand`. */
  command?: QwenCommand;
  onNotification: AcpClientOptions["onNotification"];
  onRequest: AcpClientOptions["onRequest"];
}

/**
 * Men-spawn `node <cli-entry.js> --acp`. Flag-nya `--acp`; JANGAN `--experimental-acp`
 * (alias usang yang mencetak warning deprecation). cwd tetap disetel ke workspace walau
 * `session/new` juga menerima cwd per sesi — sama dengan perilaku shim `qwen` di terminal.
 * Env diteruskan apa adanya: berbeda dari opencode, Qwen tidak punya env konfigurasi
 * izin (mode disetel lewat `session/set_config_option` setelah sesi dibuat, Q9).
 */
export async function spawnQwenAcp(options: SpawnQwenAcpOptions): Promise<QwenAcpProcess> {
  const baseEnv = options.env ?? process.env;
  const resolved = options.command ?? (await resolveQwenCommand(baseEnv));
  if (!resolved) throw new QwenNotInstalledError();
  let child: ChildProcess;
  try {
    child = spawn(resolved.command, [...resolved.args, "--acp"], {
      cwd: options.cwd,
      env: baseEnv,
      stdio: "pipe",
      windowsHide: true,
      shell: false,
    });
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "ENOENT") throw new QwenNotInstalledError();
    throw cause;
  }
  trackProcess(child);
  // Ekor stderr hanya diagnostik saat crash: warning Node 24 ("high temporary memory
  // usage during shell safety checks", upstream qwen-code#15165) dicetak sekali di awal
  // dan BUKAN galat — jangan menampilkannya sebagai kegagalan selama proses hidup.
  let stderrTail = "";
  let alive = true;
  let killed = false;
  const client = new AcpClient({
    write: (line) => {
      if (alive) child.stdin?.write(line);
    },
    onNotification: options.onNotification,
    onRequest: options.onRequest,
  });
  child.stdout?.setEncoding("utf8");
  child.stderr?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string) => client.push(chunk));
  child.stderr?.on("data", (chunk: string) => {
    stderrTail = (stderrTail + chunk).slice(-STDERR_LIMIT);
  });
  child.stdin?.on("error", () => undefined);
  const exited = new Promise<{ error: string | null }>((resolve) => {
    const end = (error: string | null): void => {
      if (!alive) return;
      alive = false;
      client.close(new Error(error ?? "qwen process stopped"));
      resolve({ error });
    };
    child.on("error", (cause) =>
      end(
        (cause as NodeJS.ErrnoException).code === "ENOENT"
          ? "ENOENT: qwen not found"
          : cause.message,
      ),
    );
    child.on("close", (code, signal) => {
      end(
        code !== 0 && !killed
          ? stderrTail.trim() || `qwen exited with code ${code ?? signal ?? "?"}`
          : null,
      );
    });
  });
  return {
    client,
    exited,
    get alive() {
      return alive;
    },
    kill: () => {
      if (killed) return;
      killed = true;
      child.stdin?.end();
      killTree(child);
    },
  };
}

/** `qwen --version` (lewat pasangan spawn hasil resolver); tidak pernah membuka sesi. */
export function readQwenStatus(
  env: NodeJS.ProcessEnv = process.env,
  command?: QwenCommand | null,
): Promise<QwenStatus> {
  return new Promise((resolve) => {
    void (async () => {
      const resolved = command ?? (await resolveQwenCommand(env));
      if (!resolved) return resolve({ installed: false, reason: "not-found" });
      execFile(
        resolved.command,
        [...resolved.args, "--version"],
        { windowsHide: true, timeout: COMMAND_TIMEOUT_MS, env, shell: false },
        (error, stdout) => {
          if (error !== null) {
            resolve({
              installed: false,
              reason: (error as NodeJS.ErrnoException).code === "ENOENT" ? "not-found" : "failed",
            });
            return;
          }
          resolve({ installed: true, version: parseQwenVersion(String(stdout ?? "")) });
        },
      );
    })();
  });
}

/**
 * Membaca daftar model dari `qwen` milik user (pola `fetchOpencodeModels`): satu proses
 * `qwen --acp` berumur pendek, `initialize` + `session/new` di folder sementara, daftar model
 * dibaca dari `models.availableModels` (bentuk nyata probe Q0), lalu proses ditutup.
 *
 * Invariant (probe Q0):
 * - `initialize` tidak pernah menolak walau belum login; galat auth baru muncul di
 *   `session/new` sebagai `-32000` → `source: "needs-login"` (status, bukan galat).
 * - Qwen TIDAK punya `session/delete` (beda dari opencode yang menghapus sesi scratch
 *   best-effort); sesi scratch cukup ditinggal saat proses dimatikan — riwayatnya di
 *   `~/.qwen/projects/<project_id>/chats/` milik folder sementara dan tidak terlihat UI.
 * - Timeout/kegagalan apa pun → `source: "unavailable"` (tidak pernah melempar).
 */
export async function fetchQwenModels(
  env: NodeJS.ProcessEnv = process.env,
  command?: QwenCommand | null,
): Promise<QwenModelList> {
  let proc: QwenAcpProcess | null = null;
  const timer = setTimeout(() => proc?.kill(), MODEL_LIST_TIMEOUT_MS);
  try {
    proc = await spawnQwenAcp({
      cwd: tmpdir(),
      env,
      ...(command ? { command } : {}),
      onNotification: () => undefined,
      onRequest: () => Promise.reject(new Error("unsupported")),
    });
    await proc.client.request("initialize", QWEN_ACP_INITIALIZE_PARAMS, MODEL_LIST_TIMEOUT_MS);
    const created = await proc.client.request(
      "session/new",
      { cwd: tmpdir(), mcpServers: [] },
      MODEL_LIST_TIMEOUT_MS,
    );
    return toQwenModelList(selectQwenModels(created), selectQwenEffortLevels(created));
  } catch (cause) {
    // -32000 hanya datang dari `session/new` (auth); sinyal lain (tidak terpasang, timeout,
    // proses mati) semuanya "unavailable" — pemanggil tidak boleh crash karena fetch model.
    if (cause instanceof AcpRpcError && cause.code === QWEN_AUTH_ERROR_CODE) {
      return { source: "needs-login", models: [], effortLevels: [] };
    }
    return { source: "unavailable", models: [], effortLevels: [] };
  } finally {
    clearTimeout(timer);
    proc?.kill();
  }
}
