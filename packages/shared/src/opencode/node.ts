/**
 * Node side of the opencode module: finds the user's `opencode` binary, spawns `opencode acp`
 * and wires its stdio to an `AcpClient`. Never reads opencode's auth files, never installs
 * anything, never writes `opencode.json`. Used by the desktop `opencode-service` (status and
 * model list, T5) and the zcode-cli engine (T6).
 */
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { AcpClient, readAcpThoughtLevel, type AcpClientOptions } from "../acp/index.js";
import { ACP_INITIALIZE_PARAMS } from "./acp.js";
import { OPENCODE_BINARY_ENV, type OpencodeModel, type OpencodeStatus } from "./contract.js";
import { parseAcpConfigOptions, selectOpencodeModels } from "./models.js";
import { buildOpencodeEnv, parseOpencodeVersion } from "./policy.js";

const COMMAND_TIMEOUT_MS = 15_000;
const MODEL_LIST_TIMEOUT_MS = 30_000;
/** Budget for reading effort levels model by model (about 20 ms per model). */
const EFFORT_LIST_BUDGET_MS = 10_000;
const STDERR_LIMIT = 2_000;

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function pathDirs(env: NodeJS.ProcessEnv): string[] {
  // Windows keeps the variable as `Path`; names are matched case-insensitively.
  const key = Object.keys(env).find((name) => name.toUpperCase() === "PATH");
  return (key ? (env[key] ?? "") : "").split(delimiter).filter((dir) => dir !== "");
}

/**
 * Finds the real `opencode` executable. On Windows the npm shim `opencode.cmd` cannot be
 * spawned without a shell (EINVAL) and bare `opencode` gives ENOENT, so the shim is parsed (or
 * the conventional `node_modules/@opencode/cli/bin/opencode.exe` next to it is used) and the
 * `.exe` is spawned directly. On macOS/Linux `opencode` is taken from PATH.
 * `FUNGU_OPENCODE_BIN` overrides everything. `null` = not installed.
 */
export async function resolveOpencodeCommand(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): Promise<string | null> {
  const override = env[OPENCODE_BINARY_ENV]?.trim();
  if (override) return (await exists(override)) ? override : null;
  for (const dir of pathDirs(env)) {
    if (platform !== "win32") {
      const bin = join(dir, "opencode");
      if (await exists(bin)) return bin;
      continue;
    }
    const exe = join(dir, "opencode.exe");
    if (await exists(exe)) return exe;
    const shim = join(dir, "opencode.cmd");
    if (!(await exists(shim))) continue;
    const fromShim = await readShimTarget(shim, dir);
    if (fromShim && (await exists(fromShim))) return fromShim;
    const conventional = join(dir, "node_modules", "@opencode", "cli", "bin", "opencode.exe");
    if (await exists(conventional)) return conventional;
  }
  return null;
}

/** npm shim line: `"%dp0%\node_modules\@opencode\cli\bin\opencode.exe"   %*`. */
async function readShimTarget(shim: string, dir: string): Promise<string | null> {
  try {
    const text = await readFile(shim, "utf8");
    const match = /"(?:%dp0%|%~dp0)[\\/]*([^"]+?\.exe)"/i.exec(text);
    if (match?.[1]) return join(dir, ...match[1].split(/[\\/]+/).filter(Boolean));
    const absolute = /"([A-Za-z]:[^"]+?\.exe)"/.exec(text);
    return absolute?.[1] && isAbsolute(absolute[1]) ? absolute[1] : null;
  } catch {
    return null;
  }
}

/**
 * Kills the whole process tree. On Windows `opencode.exe` may start helper processes, so
 * `taskkill /T /F` is used; on macOS/Linux SIGTERM to the direct child is enough.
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

/** One `exit` listener for all processes so `opencode` children never outlive the host. */
function trackProcess(child: ChildProcess): void {
  liveProcesses.add(child);
  child.once("close", () => liveProcesses.delete(child));
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once("exit", () => {
    for (const live of liveProcesses) killTree(live);
  });
}

/** Thrown when `opencode` cannot be found or started; callers map it to `notInstalled`. */
export class OpencodeNotInstalledError extends Error {
  constructor() {
    super("opencode is not installed (command not found)");
    this.name = "OpencodeNotInstalledError";
  }
}

export interface OpencodeAcpProcess {
  readonly client: AcpClient;
  /** Settles with the exit description when the process ends (`error` = non-zero/crash). */
  readonly exited: Promise<{ error: string | null }>;
  readonly alive: boolean;
  kill(): void;
}

export interface StartOpencodeAcpOptions {
  cwd: string;
  env?: NodeJS.ProcessEnv;
  /** Explicit binary (tests); default = `resolveOpencodeCommand`. */
  command?: string;
  onNotification: AcpClientOptions["onNotification"];
  onRequest: AcpClientOptions["onRequest"];
}

/** Spawns `opencode acp` with the ask-permission config injected through the environment. */
export async function startOpencodeAcp(
  options: StartOpencodeAcpOptions,
): Promise<OpencodeAcpProcess> {
  const baseEnv = options.env ?? process.env;
  const command = options.command ?? (await resolveOpencodeCommand(baseEnv));
  if (!command) throw new OpencodeNotInstalledError();
  let child: ChildProcess;
  try {
    child = spawn(command, ["acp"], {
      cwd: options.cwd,
      // Semua env user dibiarkan apa adanya; hanya `OPENCODE_CONFIG_CONTENT` yang digabung
      // (Fungu menang untuk `permissions`), lihat policy.ts.
      env: buildOpencodeEnv(baseEnv),
      stdio: "pipe",
      windowsHide: true,
      shell: false,
    });
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "ENOENT") throw new OpencodeNotInstalledError();
    throw cause;
  }
  trackProcess(child);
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
      client.close(new Error(error ?? "opencode process stopped"));
      resolve({ error });
    };
    child.on("error", (cause) =>
      end(
        (cause as NodeJS.ErrnoException).code === "ENOENT"
          ? "ENOENT: opencode not found"
          : cause.message,
      ),
    );
    child.on("close", (code, signal) => {
      end(
        code !== 0 && !killed
          ? stderrTail.trim() || `opencode exited with code ${code ?? signal ?? "?"}`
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

/** `opencode --version`; never opens a session. */
export function readOpencodeStatus(
  env: NodeJS.ProcessEnv = process.env,
  command?: string | null,
): Promise<OpencodeStatus> {
  return new Promise((resolve) => {
    void (async () => {
      const resolved = command ?? (await resolveOpencodeCommand(env));
      if (!resolved) return resolve({ installed: false, reason: "not-found" });
      execFile(
        resolved,
        ["--version"],
        { windowsHide: true, timeout: COMMAND_TIMEOUT_MS, env, shell: false },
        (error, stdout) => {
          if (error !== null) {
            resolve({
              installed: false,
              reason: (error as NodeJS.ErrnoException).code === "ENOENT" ? "not-found" : "failed",
            });
            return;
          }
          resolve({ installed: true, version: parseOpencodeVersion(String(stdout ?? "")) });
        },
      );
    })();
  });
}

/**
 * opencode reports `effort` only for the active model, so select each model once in the scratch
 * session (this does not change the user's default model). Models left over when the budget runs
 * out, or after a failed request, simply get no effort control: the list itself must survive.
 */
async function addEffortLevels(
  proc: OpencodeAcpProcess,
  sessionId: string,
  models: OpencodeModel[],
): Promise<void> {
  const deadline = Date.now() + EFFORT_LIST_BUDGET_MS;
  for (const model of models) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return;
    try {
      const response = await proc.client.request<{ configOptions?: unknown }>(
        "session/set_config_option",
        { sessionId, configId: "model", value: model.value },
        remaining,
      );
      const levels = readAcpThoughtLevel(response.configOptions)?.levels;
      if (levels) model.effortLevels = levels;
    } catch {
      return;
    }
  }
}

/**
 * Asks the user's opencode for its model list: one short-lived `acp` process, `initialize` +
 * `session/new` in a scratch directory, every model out of `configOptions` (all providers),
 * then the scratch session is deleted and the process killed. `null` on failure or timeout.
 */
export async function fetchOpencodeModels(
  env: NodeJS.ProcessEnv = process.env,
  command?: string | null,
): Promise<OpencodeModel[] | null> {
  let proc: OpencodeAcpProcess | null = null;
  const timer = setTimeout(() => proc?.kill(), MODEL_LIST_TIMEOUT_MS);
  try {
    proc = await startOpencodeAcp({
      cwd: tmpdir(),
      env,
      ...(command ? { command } : {}),
      onNotification: () => undefined,
      onRequest: () => Promise.reject(new Error("unsupported")),
    });
    await proc.client.request("initialize", ACP_INITIALIZE_PARAMS, MODEL_LIST_TIMEOUT_MS);
    const created = await proc.client.request<{ sessionId?: string; configOptions?: unknown }>(
      "session/new",
      { cwd: tmpdir(), mcpServers: [] },
      MODEL_LIST_TIMEOUT_MS,
    );
    const models = selectOpencodeModels(parseAcpConfigOptions(created.configOptions));
    if (typeof created.sessionId === "string") {
      await addEffortLevels(proc, created.sessionId, models);
      // Best effort: do not leave a scratch session in the user's opencode history.
      await proc.client
        .request("session/delete", { sessionId: created.sessionId }, 5_000)
        .catch(() => undefined);
    }
    return models;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    proc?.kill();
  }
}
