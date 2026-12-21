/**
 * claude-cli-service implementation (Node). Runs only `claude --version`, `claude auth status`
 * and a short-lived `claude -p` stream-json process that answers `initialize`. Never reads
 * tokens or login files, never makes API calls itself (docs/claude-subscription.md).
 */
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  claudeInitializeLine,
  parseClaudeLoginStatus,
  parseClaudeModelListLine,
  parseClaudeUsageText,
  parseClaudeVersion,
  sanitizeClaudeChatEnv,
  toClaudeModelList,
  type ClaudeCliModel,
  type ClaudeCliModelList,
  type ClaudeCliStatus,
  type ClaudeQuotaSnapshot,
} from "@zcode/shared/claude-cli";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { ClaudeCliLoginStart, ClaudeCliUsage, IClaudeCliService } from "./contract.js";

const COMMAND_TIMEOUT_MS = 15_000;
const MODEL_LIST_TIMEOUT_MS = 30_000;
/**
 * `/usage` kadang butuh ~15 detik saat CLI cold start/ jaringan lambat (terukur 14,9 dtk di
 * Windows), jadi timeout umum 15 dtk membuat percobaan gagal tepat di ambang. 30 dtk memberi
 * ruang untuk variasi itu tanpa menahan UI: hasil sudah di-cache dan selalu ada nilai lama.
 */
const USAGE_TIMEOUT_MS = 30_000;
/** Browser login must finish within this time; after that the login process is stopped. */
const LOGIN_TIMEOUT_MS = 5 * 60_000;
/** A successful `/usage` answer is reused for this long; hover within it spawns no process. */
const USAGE_THROTTLE_MS = 30_000;
/**
 * 原因：`/usage` 失败（超时、解析不到）时没有成功值可用于节流，每次 hover 都会新开一个 `claude`
 * 进程。失败后的冷却期内直接返回旧值（stale），不再启动进程；`refresh: true` 仍会强制执行。
 */
const USAGE_FAILURE_BACKOFF_MS = 60_000;
/** How long `login()` waits for the CLI to hand over the OAuth URL before returning without it. */
const LOGIN_URL_WAIT_MS = 15_000;
const LOGIN_URL_POLL_MS = 250;

const logger = createServiceLogger("claude-cli-service");

interface CommandResult {
  stdout: string;
  notFound: boolean;
  failed: boolean;
}

interface CommandOptions {
  /** Working directory; `/usage` runs in the temp dir so no project MCP/settings are loaded. */
  cwd?: string;
  /** Perintah ini butuh waktu lebih dari default (mis. `/usage` saat CLI cold start). */
  timeoutMs?: number;
}

function runClaude(
  command: string,
  args: string[],
  options: CommandOptions = {},
): Promise<CommandResult> {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      {
        windowsHide: true,
        timeout: options.timeoutMs ?? COMMAND_TIMEOUT_MS,
        env: sanitizeClaudeChatEnv(process.env),
        cwd: options.cwd,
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

/**
 * 原因（2026-12-04，用户第三次反馈"Waiting for login…但登录页不出现"）：日志显示
 * `claude login started` 后 5 分钟超时，CLI 进程正常，但它默认的 opener（Windows 上
 * `rundll32 url,OpenURL`）从 Fungu Host 这种隐藏窗口的后台进程里调用时会静默失败。
 * 实测 CLI 每次都会把带 localhost 回调的 OAuth URL 交给 `BROWSER` 指向的程序。
 *
 * 修复：用户没有自己设置 `BROWSER` 时，指向一个只把 URL 写进临时文件的 .cmd，由 Fungu
 * 读出 URL 交给 UI，UI 再用平台的 openExternal（Electron shell，前台进程）打开浏览器。
 * OAuth 本身仍完全由 CLI 处理（回调监听、写凭据），Fungu 只负责"打开这个网址"。
 */
async function createLoginUrlCapture(): Promise<{
  env: NodeJS.ProcessEnv;
  readUrl: () => Promise<string | undefined>;
  dispose: () => void;
} | null> {
  if (process.platform !== "win32" || process.env.BROWSER) return null;
  try {
    const dir = await mkdtemp(join(tmpdir(), "fungu-claude-login-"));
    const urlFile = join(dir, "url.txt");
    const opener = join(dir, "open-url.cmd");
    // %1 保留 CLI 传入的双引号，URL 里的 & 不会被 cmd 当成命令分隔符；读取时再去掉引号。
    await writeFile(opener, `@echo %1> "${urlFile}"\r\n`, "utf8");
    return {
      env: { BROWSER: opener },
      readUrl: async () => {
        const text = await readFile(urlFile, "utf8").catch(() => "");
        const url = text.trim().replace(/^"|"$/g, "");
        return url.startsWith("https://") ? url : undefined;
      },
      dispose: () => {
        void rm(dir, { recursive: true, force: true }).catch(() => undefined);
      },
    };
  } catch (cause) {
    logger.warn(undefined, "claude login url capture unavailable", { error: String(cause) });
    return null;
  }
}

/** One running login process; `stop` ends it (timeout, or replaced by a later click). */
interface RunningLogin {
  /** OAuth URL handed over by the CLI, once captured; returned again when Login is clicked twice. */
  url?: string;
  stop: () => void;
}

export function createClaudeCliService(options: { command?: string } = {}): IClaudeCliService {
  const command = options.command ?? "claude";
  let lastVersion: string | null = null;
  let cachedModels: { version: string | null; list: ClaudeCliModelList } | null = null;
  let pendingModels: Promise<ClaudeCliModelList> | null = null;
  let runningLogin: RunningLogin | null = null;
  // Usage state lives only here (Host = single owner). `usageFetchedAt` is set on success only,
  // so the 30 s throttle measures the age of the value that is actually shown.
  let usageQuota: ClaudeQuotaSnapshot | null = null;
  let usageFetchedAt = 0;
  // Waktu percobaan gagal terakhir; dipakai untuk jeda 60 dtk (`USAGE_FAILURE_BACKOFF_MS`). 0 = tidak ada.
  let usageFailedAt = 0;
  // Generasi cache kuota: dinaikkan `invalidateUsage()`. Fetch yang dimulai sebelum invalidasi
  // (generasi lama) tidak boleh menulis penanda throttle/jeda gagal untuk nilai baru.
  let usageGeneration = 0;
  let pendingUsage: { promise: Promise<ClaudeCliUsage>; generation: number } | null = null;
  let lastUsageOutcome: string | null = null;

  /** Logs once per outcome change (not per call); no percentages or account data. */
  const logUsageOutcome = (outcome: string): void => {
    if (outcome === lastUsageOutcome) return;
    lastUsageOutcome = outcome;
    logger.info(undefined, "claude usage query outcome changed", { outcome });
  };

  /**
   * 原因：UI 要显示账号级配额，但 `rate_limit_event` 只在模型回合结束后才出现，而且每个会话各自
   * 持有一份。`claude -p /usage` 不消耗模型回合，直接返回账号配额。
   * 失败（超时、解析不到两行）时保留旧值并标记 stale，避免 UI 因一次失败闪成空白。
   * ENOENT 表示 CLI 已不存在，旧值也不再有效，因此清空缓存。
   */
  const fetchUsage = async (generation: number): Promise<ClaudeCliUsage> => {
    try {
      const result = await runClaude(command, ["-p", "/usage"], {
        cwd: tmpdir(),
        timeoutMs: USAGE_TIMEOUT_MS,
      });
      if (result.notFound) {
        usageQuota = null;
        usageFetchedAt = 0;
        usageFailedAt = 0;
        logUsageOutcome("not-found");
        return { quota: null, stale: false };
      }
      // A failed or timed-out run may leave partial stdout; only a clean exit is parsed.
      const parsed = result.failed ? null : parseClaudeUsageText(result.stdout, new Date());
      if (parsed) {
        usageQuota = parsed;
        // 原因: invalidasi saat fetch berjalan berarti nilai ini mungkin mendahului giliran;
        // jangan jadikan dasar throttle 30 dtk. Penanda hanya ditulis bila generasi masih sama.
        if (generation === usageGeneration) {
          usageFetchedAt = Date.now();
          usageFailedAt = 0;
        }
        logUsageOutcome("ok");
        return { quota: parsed, stale: false };
      }
      if (generation === usageGeneration) usageFailedAt = Date.now();
      logUsageOutcome("failed");
      return { quota: usageQuota, stale: true };
    } catch (cause) {
      // Defensive: runClaude and the parser do not throw; keep the contract "never throws".
      if (generation === usageGeneration) usageFailedAt = Date.now();
      logger.warn(undefined, "claude usage query threw", { error: String(cause) });
      return { quota: usageQuota, stale: true };
    }
  };

  const getUsage = (options: { refresh?: boolean } = {}): Promise<ClaudeCliUsage> => {
    if (
      !options.refresh &&
      usageQuota !== null &&
      Date.now() - usageFetchedAt < USAGE_THROTTLE_MS
    ) {
      return Promise.resolve({ quota: usageQuota, stale: false });
    }
    // Jeda gagal: hover berikutnya dalam 60 dtk setelah percobaan gagal tidak menjalankan `claude` lagi.
    if (!options.refresh && Date.now() - usageFailedAt < USAGE_FAILURE_BACKOFF_MS) {
      return Promise.resolve({ quota: usageQuota, stale: true });
    }
    const generation = usageGeneration;
    // Single-flight: concurrent callers (several hovers, mount + timer) share one process.
    if (pendingUsage) {
      if (pendingUsage.generation === generation) return pendingUsage.promise;
      // 原因: pending milik generasi lama (dimulai sebelum invalidasi) tidak boleh dipakai ulang;
      // tunggu selesai lalu panggil ulang supaya generasi baru tetap single-flight.
      return pendingUsage.promise.then(() => getUsage(options));
    }
    const promise = fetchUsage(generation).finally(() => {
      if (pendingUsage?.promise === promise) pendingUsage = null;
    });
    pendingUsage = { promise, generation };
    return promise;
  };

  /**
   * Menandai cache kuota basi setelah giliran Claude memakai kuota. Menaikkan generation dan
   * mereset throttle sukses/jeda gagal tanpa spawn; `usageQuota` lama dipertahankan agar
   * kegagalan berikutnya tetap mengembalikan nilai lama dengan `stale: true`.
   */
  const invalidateUsage = async (): Promise<void> => {
    usageGeneration += 1;
    usageFetchedAt = 0;
    usageFailedAt = 0;
  };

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
   * 修复依据（2026-12-02，用户再次反馈"点 Login 后一直 Waiting for login，浏览器不弹"）：
   * 上一版为了绕开 CLI 默认的 `rundll32 url,OpenURL`，注入 `BROWSER=explorer.exe`。实测在
   * Windows 上 `explorer.exe <url>` 并不会把 URL 交给浏览器：它会打开一个资源管理器窗口并以
   * exit 1 结束（同一台机器上 `rundll32 url,OpenURL <url>` 和 `cmd /c start "" <url>` 都能正常
   * 打开 Chrome），于是登录进程永远等不到回调。CLI 自己选择的默认 opener 反而是可用的，因此
   * 不再覆盖 `BROWSER`，登录环境与其它 claude 子进程一致（只做 sanitize，保留用户自己的设置）。
   */
  const login = async (): Promise<ClaudeCliLoginStart> => {
    if (runningLogin) return { started: true, url: runningLogin.url };
    const capture = await createLoginUrlCapture();
    const child = spawn(command, ["auth", "login", "--claudeai"], {
      env: { ...sanitizeClaudeChatEnv(process.env), ...capture?.env },
      stdio: "ignore",
      windowsHide: true,
      shell: false,
    });
    const started = await new Promise<boolean>((resolve) => {
      child.once("spawn", () => resolve(true));
      child.once("error", () => resolve(false));
    });
    if (!started) {
      capture?.dispose();
      return { started: false };
    }
    let timer: NodeJS.Timeout | null = null;
    let exited = false;
    /**
     * 结束这次登录：清掉超时定时器、杀掉 CLI 进程树，并立刻释放单例状态，使下一次点击
     * Login 能马上开启新进程（不等 exit 事件）。exit 回调会比对 stop，避免误清新一轮登录。
     */
    const stop = (): void => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      killTree(child);
      if (runningLogin?.stop === stop) runningLogin = null;
    };
    const current: RunningLogin = { stop };
    runningLogin = current;
    timer = setTimeout(() => {
      logger.warn(undefined, "claude login timed out");
      stop();
    }, LOGIN_TIMEOUT_MS);
    // Error listener kept after spawn: an error later would otherwise crash the process.
    child.on("error", (cause) => {
      logger.warn(undefined, "claude login process error", { error: String(cause) });
    });
    child.once("exit", () => {
      exited = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (runningLogin?.stop === stop) runningLogin = null;
      capture?.dispose();
      logger.info(undefined, "claude login process finished");
    });
    logger.info(undefined, "claude login started");
    if (!capture) return { started: true };
    // CLI 启动后很快就会调用 BROWSER；等到 URL 出现（或进程结束 / 被取消）再返回。
    for (let waited = 0; waited < LOGIN_URL_WAIT_MS; waited += LOGIN_URL_POLL_MS) {
      const url = await capture.readUrl();
      if (url) {
        current.url = url;
        logger.info(undefined, "claude login url captured");
        return { started: runningLogin === current, url };
      }
      if (exited || runningLogin !== current) break;
      await new Promise((resolve) => setTimeout(resolve, LOGIN_URL_POLL_MS));
    }
    logger.warn(undefined, "claude login url not captured");
    return { started: runningLogin === current };
  };

  /**
   * 取消正在等待的登录（UI 的 Esc / Ctrl+C / Cancel）。没在登录时是空操作，可重复调用。
   * 与 timeout 走同一个 stop()，所以进程、定时器和单例状态一起释放。
   */
  const cancelLogin = async (): Promise<void> => {
    const active = runningLogin;
    if (!active) return;
    active.stop();
    logger.info(undefined, "claude login cancelled");
  };

  return { getStatus, getModels, getUsage, invalidateUsage, login, cancelLogin };
}
