/**
 * Permintaan judul sesi ke binary `claude` resmi milik user (docs/fungu/session-title-ai.md).
 *
 * Kenapa proses terpisah: `claude -p` tidak menulis judul sendiri (yang menulis `ai-title`
 * hanya mode interaktif), dan menyelipkan permintaan judul ke proses chat yang sama akan
 * mengotori konteks percakapan. Jadi satu panggilan kecil `haiku`, tanpa alat, tanpa sesi
 * (`--no-session-persistence`) — tidak ada berkas sesi sampah di `~/.claude`, dan tidak
 * muncul sebagai sesi yang bisa diimpor.
 *
 * Hanya binary resmi yang dijalankan; env dibersihkan dengan aturan yang sama seperti proses
 * chat (`sanitizeClaudeChatEnv`). Gagal apa pun = `null`; percakapan tidak boleh ikut gagal.
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  CLAUDE_TITLE_TIMEOUT_MS,
  buildClaudeTitleArgs,
  buildClaudeTitlePrompt,
  readClaudeTitleResult,
  sanitizeClaudeChatEnv,
} from "@zcode/shared/claude-cli";
import type { Logger, SessionId } from "@zcode/contracts";
import { killClaudeProcessTree, trackClaudeProcess } from "./claudeChatProcess.js";

const LOG_MODULE = "bootstrap.claude_cli_runtime";

export interface ClaudeTitleRequest {
  userText: string;
  answer?: string | null;
  command?: string;
  workingDirectory: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  sessionId?: SessionId;
  logger?: Logger;
  /** Test seam: inject a fake spawn; production uses `node:child_process`. */
  spawnFn?: typeof spawn;
}

export function requestClaudeSessionTitle(request: ClaudeTitleRequest): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let child: ChildProcess;
    const finish = (title: string | null): void => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(title);
    };

    try {
      child = (request.spawnFn ?? spawn)(
        request.command ?? "claude",
        buildClaudeTitleArgs(),
        {
          cwd: request.workingDirectory,
          env: sanitizeClaudeChatEnv(request.env ?? process.env),
          stdio: "pipe",
          windowsHide: true,
        },
      );
    } catch (error) {
      warn(request, "Claude title process could not start", error);
      finish(null);
      return;
    }

    // Sama seperti proses chat: child judul tidak boleh hidup lebih lama dari zcode-cli.
    trackClaudeProcess(child);
    timer = setTimeout(() => {
      killClaudeProcessTree(child);
      finish(null);
      debug(request, "Claude title request timed out");
    }, request.timeoutMs ?? CLAUDE_TITLE_TIMEOUT_MS);

    let stdout = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr?.on("data", () => undefined);
    child.stdin?.on("error", () => undefined);
    child.on("error", (error) => {
      warn(request, "Claude title process failed", error);
      finish(null);
    });
    child.on("close", (code) => {
      if (code !== 0) {
        debug(request, "Claude title request exited non-zero", { code });
        finish(null);
        return;
      }
      const title = readClaudeTitleResult(stdout);
      if (!title) debug(request, "Claude title response was not usable");
      finish(title);
    });
    child.stdin?.end(buildClaudeTitlePrompt(request.userText, request.answer ?? null));
  });
}

function debug(
  request: ClaudeTitleRequest,
  message: string,
  extra?: Record<string, unknown>,
): void {
  request.logger?.debug(message, {
    module: LOG_MODULE,
    ...(request.sessionId ? { sessionId: request.sessionId } : {}),
    ...extra,
  });
}

function warn(request: ClaudeTitleRequest, message: string, error: unknown): void {
  request.logger?.warn(message, {
    module: LOG_MODULE,
    ...(request.sessionId ? { sessionId: request.sessionId } : {}),
    errorMessage: error instanceof Error ? error.message : String(error),
  });
}
