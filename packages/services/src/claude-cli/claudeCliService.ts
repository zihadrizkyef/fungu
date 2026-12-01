/**
 * claude-cli-service implementation (Node). Runs only `claude --version`, `claude auth status`
 * and a short-lived `claude -p` stream-json process that answers `initialize`. Never reads
 * tokens or login files, never makes API calls itself (docs/claude-subscription.md).
 */
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { tmpdir } from "node:os";
import {
  claudeInitializeLine,
  parseClaudeLoginStatus,
  parseClaudeModelListLine,
  parseClaudeVersion,
  sanitizeClaudeChatEnv,
  toClaudeModelList,
  type ClaudeCliModel,
  type ClaudeCliModelList,
  type ClaudeCliStatus,
} from "@zcode/shared/claude-cli";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { ClaudeCliLoginStart, IClaudeCliService } from "./contract.js";

const COMMAND_TIMEOUT_MS = 15_000;
const MODEL_LIST_TIMEOUT_MS = 30_000;
/** Browser login must finish within this time; after that the login process is stopped. */
const LOGIN_TIMEOUT_MS = 5 * 60_000;

const logger = createServiceLogger("claude-cli-service");

interface CommandResult {
  stdout: string;
  notFound: boolean;
  failed: boolean;
}

function runClaude(command: string, args: string[]): Promise<CommandResult> {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      {
        windowsHide: true,
        timeout: COMMAND_TIMEOUT_MS,
        env: sanitizeClaudeChatEnv(process.env),
        // Windows: `claude` may be a .cmd shim; .exe installs work without a shell.
        shell: false,
      },
      (error, stdout) => {
        resolve({
          stdout: String(stdout ?? ""),
          notFound: error !== null && (error as NodeJS.ErrnoException).code === "ENOENT",
          failed: error !== null,
        });
      },
    );
  });
}

function killTree(child: ChildProcess): void {
  const pid = child.pid;
  if (!pid) return;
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

/** Asks the CLI for its models via `initialize`; `null` on failure or timeout. */
function fetchClaudeModels(command: string): Promise<ClaudeCliModel[] | null> {
  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = spawn(
        command,
        ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"],
        {
          cwd: tmpdir(),
          env: sanitizeClaudeChatEnv(process.env),
          stdio: "pipe",
          windowsHide: true,
        },
      );
    } catch {
      resolve(null);
      return;
    }
    let buffer = "";
    let done = false;
    const finish = (models: ClaudeCliModel[] | null): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      killTree(child);
      resolve(models);
    };
    const timer = setTimeout(() => finish(null), MODEL_LIST_TIMEOUT_MS);
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const models = parseClaudeModelListLine(line);
        if (models) {
          finish(models);
          return;
        }
      }
    });
    child.on("error", () => finish(null));
    child.on("close", () => finish(null));
    child.stdin?.on("error", () => undefined);
    child.stdin?.write(claudeInitializeLine());
  });
}

/** One running login process; `stop` ends it (timeout, or replaced by a later click). */
interface RunningLogin {
  stop: () => void;
}

/**
 * Windows opener for `claude auth login`. The CLI's default opener is
 * `rundll32 url,OpenURL`, which is deprecated and silently does nothing in a lot of cases
 * (including when Fungu runs the CLI), leaving the button on "Menunggu login…" with no browser.
 * `explorer.exe <url>` hands the URL to the default browser reliably. A `BROWSER` the user set
 * (or Claude's own `browser` setting) still wins; we only fill the gap when none was chosen.
 */
function claudeLoginEnv(): NodeJS.ProcessEnv {
  const env = sanitizeClaudeChatEnv(process.env);
  const existing = env.BROWSER ?? env.browser;
  if (process.platform === "win32" && !existing) {
    env.BROWSER = "explorer.exe";
  }
  return env;
}

export function createClaudeCliService(
  options: { command?: string } = {},
): IClaudeCliService {
  const command = options.command ?? "claude";
  let lastVersion: string | null = null;
  let cachedModels: { version: string | null; list: ClaudeCliModelList } | null = null;
  let pendingModels: Promise<ClaudeCliModelList> | null = null;
  let runningLogin: RunningLogin | null = null;

  const getStatus = async (): Promise<ClaudeCliStatus> => {
    const version = await runClaude(command, ["--version"]);
    if (version.notFound) return { installed: false, reason: "not-found" };
    if (version.failed) return { installed: false, reason: "failed" };
    const auth = await runClaude(command, ["auth", "status"]);
    lastVersion = parseClaudeVersion(version.stdout);
    // stdout is read even when the exit code is non-zero: the CLI prints JSON when logged out.
    const login = auth.notFound ? "unknown" : parseClaudeLoginStatus(auth.stdout);
    return { installed: true, version: lastVersion, login };
  };

  const getModels = (refresh = false): Promise<ClaudeCliModelList> => {
    if (!refresh && cachedModels && cachedModels.version === lastVersion) {
      return Promise.resolve(cachedModels.list);
    }
    if (!pendingModels) {
      const version = lastVersion;
      pendingModels = fetchClaudeModels(command)
        .then((models) => {
          const list = toClaudeModelList(models);
          // Only a real CLI answer is cached; fallback aliases are retried next time.
          cachedModels = list.source === "cli" ? { version, list } : null;
          logger.info(undefined, "claude model list loaded", {
            source: list.source,
            count: list.models.length,
          });
          return list;
        })
        .finally(() => {
          pendingModels = null;
        });
    }
    return pendingModels;
  };

  /**
   * 原因：用户不想为登录开终端。Fungu 只启动官方 `claude auth login`（它自己开浏览器并接收
   * 回调），不读 token 也不自建登录流程。进程只允许一个：登录中再次点击直接复用它。
   *
   * 修复依据（2026-12-01，用户反馈"点 Login 后一直 Menunggu login，浏览器不弹"）：
   * CLI 2.1.x 在 Windows 打开浏览器用的是 `rundll32 url,OpenURL`——已废弃，而且在子进程里
   * 经常静默失败。日志证据：`claude login started` 之后只有 `getStatus` 轮询直到 5 分钟超时，
   * Chrome 历史里也没有对应访问；同样的命令在普通终端里跑却能弹出浏览器。因此改为给登录子进程
   * 注入 `BROWSER=explorer.exe`：CLI 会用 `explorer.exe <url>` 把网址交给默认浏览器，可靠得多。
   * 用户自己设置的 `BROWSER`（或 Claude 自身配置的 browser）优先，不覆盖。
   */
  const login = async (): Promise<ClaudeCliLoginStart> => {
    if (runningLogin) return { started: true };
    const child = spawn(command, ["auth", "login", "--claudeai"], {
      env: claudeLoginEnv(),
      stdio: "ignore",
      windowsHide: true,
      shell: false,
    });
    const started = await new Promise<boolean>((resolve) => {
      child.once("spawn", () => resolve(true));
      child.once("error", () => resolve(false));
    });
    if (!started) return { started: false };
    const stop = (): void => {
      killTree(child);
    };
    runningLogin = { stop };
    const timer = setTimeout(() => {
      logger.warn(undefined, "claude login timed out");
      stop();
    }, LOGIN_TIMEOUT_MS);
    // Error listener kept after spawn: an error later would otherwise crash the process.
    child.on("error", (cause) => {
      logger.warn(undefined, "claude login process error", { error: String(cause) });
    });
    child.once("exit", () => {
      clearTimeout(timer);
      if (runningLogin?.stop === stop) runningLogin = null;
      logger.info(undefined, "claude login process finished");
    });
    logger.info(undefined, "claude login started");
    return { started: true };
  };

  return { getStatus, getModels, login };
}
