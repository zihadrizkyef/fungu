/**
 * Probe konektor claude.ai yang belum login (docs/fungu/claude-mcp-konektor.md).
 *
 * Bug 根因：`claude -p` 中未登录（needs-auth）的 claude.ai 连接器会按 URL 去重，遮住同 URL 的
 * 插件/用户 MCP（实测 "claude.ai Sera-App" 遮住已登录的 plugin:sera-scrum:sera-app，工具全部消失；
 * 交互式 CLI 不受影响）。修复：spawn 聊天进程前用短命进程问 `mcp_status`，把 needs-auth 的
 * claude.ai 连接器经 `--settings deniedMcpServers` 屏蔽，被遮住的 MCP 即恢复。
 * 竞态修复（2026-12-04 实测 6 次中 3 次漏判）：claude.ai 连接器列表在 CLI 启动后约 0.3–1 秒才异步
 * 加载，首个 mcp_status 可能完全没有这些条目，旧实现只问一次就返回空列表，Sera-App 随后照样遮住插件。
 * 现在每 300ms 重问，直到出现 claude.ai 条目；自首个回复起 5 秒仍无条目（账号没有 claude.ai
 * 连接器）则不屏蔽任何连接器。
 * 失败/超时只返回空列表，聊天照常启动。
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  claudeMcpStatusLine,
  parseClaudeAiConnectorStatus,
  sanitizeClaudeChatEnv,
} from "@zcode/shared/claude-cli";
import { killClaudeProcessTree, trackClaudeProcess } from "./claudeChatProcess.js";

const PROBE_TIMEOUT_MS = 15_000;
/** Jeda antar `mcp_status` selama daftar konektor claude.ai belum dimuat. */
const STATUS_POLL_INTERVAL_MS = 300;
/** Batas tunggu daftar konektor claude.ai, dihitung sejak balasan `mcp_status` pertama. */
const CLAUDE_AI_LIST_WAIT_MS = 5_000;
/** Status login konektor bisa berubah (user login di claude.ai); probe diulang setelah ini. */
const CACHE_TTL_MS = 5 * 60_000;

interface CacheEntry {
  at: number;
  names: Promise<string[]>;
}

const cache = new Map<string, CacheEntry>();

function probe(command: string, cwd: string, env: NodeJS.ProcessEnv): Promise<string[]> {
  return new Promise((resolve) => {
    let child: ChildProcess;
    try {
      child = spawn(
        command,
        ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"],
        { cwd, env: sanitizeClaudeChatEnv(env), stdio: "pipe", windowsHide: true },
      );
    } catch {
      resolve([]);
      return;
    }
    trackClaudeProcess(child);
    let buffer = "";
    let done = false;
    let firstReplyAt: number | null = null;
    let pollTimer: NodeJS.Timeout | undefined;
    const finish = (names: string[]): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(pollTimer);
      killClaudeProcessTree(child);
      resolve(names);
    };
    const timer = setTimeout(() => finish([]), PROBE_TIMEOUT_MS);
    const askStatus = (): void => {
      if (!done) child.stdin?.write(claudeMcpStatusLine());
    };
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const status = parseClaudeAiConnectorStatus(line);
        if (!status) continue;
        const now = Date.now();
        firstReplyAt ??= now;
        if (status.claudeAiLoaded || now - firstReplyAt >= CLAUDE_AI_LIST_WAIT_MS) {
          finish(status.unauthenticated);
          return;
        }
        pollTimer = setTimeout(askStatus, STATUS_POLL_INTERVAL_MS);
      }
    });
    child.on("error", () => finish([]));
    child.on("close", () => finish([]));
    child.stdin?.on("error", () => undefined);
    askStatus();
  });
}

/** Nama konektor claude.ai `needs-auth` untuk `cwd` (cache 5 menit per `cwd`). */
export function unauthenticatedClaudeAiConnectors(options: {
  workingDirectory: string;
  command?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<string[]> {
  const key = options.workingDirectory;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.names;
  const names = probe(options.command ?? "claude", key, options.env ?? process.env);
  cache.set(key, { at: Date.now(), names });
  return names;
}
