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
 * Karena itu resolver di sini mengembalikan pasangan `{command, args}` (bukan satu path)
 * dan regex target shim menarget `.js`; logikanya tidak identik dengan opencode sehingga
 * tidak diangkat ke helper bersama (keputusan Q5, tercatat di papan kerja).
 */
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { AcpClient, AcpRpcError, type AcpClientOptions } from "../acp/index.js";
import {
  QWEN_ACP_INITIALIZE_PARAMS,
  QWEN_AUTH_ERROR_CODE,
  QWEN_CLI_BINARY_ENV,
  type QwenModelList,
  type QwenStatus,
} from "./contract.js";
import { selectQwenModels, toQwenModelList } from "./models.js";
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
 * node. macOS/Linux: bin `qwen` dari PATH bisa di-spawn langsung. `FUNGU_QWEN_BIN`
 * meng-override semua: file `.js` dijalankan lewat node, selain itu dianggap executable
 * langsung. `null` = tidak terpasang.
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
    const nodeCommand = async (): Promise<string> => resolveNodeExecutable(env, dir, platform);
    const fromShim = await readShimEntry(shim, dir);
    if (fromShim && (await exists(fromShim))) {
      return { command: await nodeCommand(), args: [fromShim] };
    }
    const conventional = join(dir, "node_modules", "@qwen-code", "qwen-code", "cli-entry.js");
    if (await exists(conventional)) {
      return { command: await nodeCommand(), args: [conventional] };
    }
  }
  return null;
}

/**
 * Baris spawn shim npm (cmd-shim, diverifikasi terhadap `%APPDATA%\npm\qwen.cmd` nyata):
 * `... & "%_prog%"  "%dp0%\node_modules\@qwen-code\qwen-code\cli-entry.js" %*`.
 * Targetnya `.js` (resolver opencode menarget `.exe`); `node.exe` di `IF EXIST` tidak
 * ikut cocok karena ekstensinya bukan `.js`.
 */
async function readShimEntry(shim: string, dir: string): Promise<string | null> {
  try {
    const text = await readFile(shim, "utf8");
    const match = /"(?:%dp0%|%~dp0)[\\/]*([^"]+?\.js)"/i.exec(text);
    if (match?.[1]) return join(dir, ...match[1].split(/[\\/]+/).filter(Boolean));
    const absolute = /"([A-Za-z]:[^"]+?\.js)"/.exec(text);
    return absolute?.[1] && isAbsolute(absolute[1]) ? absolute[1] : null;
  } catch {
    return null;
  }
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
    return toQwenModelList(selectQwenModels(created));
  } catch (cause) {
    // -32000 hanya datang dari `session/new` (auth); sinyal lain (tidak terpasang, timeout,
    // proses mati) semuanya "unavailable" — pemanggil tidak boleh crash karena fetch model.
    if (cause instanceof AcpRpcError && cause.code === QWEN_AUTH_ERROR_CODE) {
      return { source: "needs-login", models: [] };
    }
    return { source: "unavailable", models: [] };
  } finally {
    clearTimeout(timer);
    proc?.kill();
  }
}
