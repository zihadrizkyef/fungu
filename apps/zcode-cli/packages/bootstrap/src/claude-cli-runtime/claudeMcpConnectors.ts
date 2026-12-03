/**
 * Probe konektor claude.ai yang belum login (docs/fungu/claude-mcp-konektor.md).
 *
 * Bug 根因：`claude -p` 中未登录（needs-auth）的 claude.ai 连接器会按 URL 去重，遮住同 URL 的
 * 插件/用户 MCP（实测 "claude.ai Sera-App" 遮住已登录的 plugin:sera-scrum:sera-app，工具全部消失；
 * 交互式 CLI 不受影响）。修复：spawn 聊天进程前用短命进程问 `mcp_status`，把 needs-auth 的
 * claude.ai 连接器经 `--settings deniedMcpServers` 屏蔽，被遮住的 MCP 即恢复。
 * 失败/超时只返回空列表，聊天照常启动。
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  claudeMcpStatusLine,
  parseUnauthenticatedClaudeAiConnectors,
  sanitizeClaudeChatEnv,
} from "@zcode/shared/claude-cli";
import { killClaudeProcessTree, trackClaudeProcess } from "./claudeChatProcess.js";

const PROBE_TIMEOUT_MS = 15_000;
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
    const finish = (names: string[]): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      killClaudeProcessTree(child);
      resolve(names);
    };
    const timer = setTimeout(() => finish([]), PROBE_TIMEOUT_MS);
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const names = parseUnauthenticatedClaudeAiConnectors(line);
        if (names) {
          finish(names);
          return;
        }
      }
    });
    child.on("error", () => finish([]));
    child.on("close", () => finish([]));
    child.stdin?.on("error", () => undefined);
    child.stdin?.write(claudeMcpStatusLine());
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
