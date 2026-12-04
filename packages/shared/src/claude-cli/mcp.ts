/**
 * Konektor claude.ai yang belum login (docs/fungu/claude-mcp-konektor.md). Pure: proses probe
 * ada di runtime zcode-cli.
 *
 * Di mode `claude -p`, konektor claude.ai berstatus `needs-auth` menyembunyikan server MCP lain
 * (plugin/user) yang menunjuk URL sama — mis. konektor "claude.ai Sera-App" menutupi plugin
 * `sera-scrum:sera-app` yang sudah login, sehingga tool-nya hilang. Konektor `needs-auth` tidak
 * bisa dipakai di `-p` (login-nya di claude.ai), jadi Fungu memblokirnya lewat
 * `--settings {"deniedMcpServers":[...]}` agar server duplikatnya muncul lagi.
 */

/** Request id Fungu untuk `mcp_status`; balasan dicocokkan lewat id ini. */
export const CLAUDE_MCP_STATUS_REQUEST_ID = "fungu-mcp-status";

/** Satu baris stdin NDJSON: `control_request mcp_status`. */
export function claudeMcpStatusLine(): string {
  return `${JSON.stringify({
    type: "control_request",
    request_id: CLAUDE_MCP_STATUS_REQUEST_ID,
    request: { subtype: "mcp_status" },
  })}\n`;
}

/** Isi balasan `mcp_status` yang relevan untuk blokir konektor claude.ai. */
export interface ClaudeAiConnectorStatus {
  /**
   * `true` bila daftar konektor claude.ai sudah dimuat CLI (ada minimal satu entri claude.ai).
   * 根因：CLI 异步加载 claude.ai 连接器列表，首个 mcp_status 常常还没有这些条目；此时判定会漏掉
   * needs-auth 的连接器，随后它们加载完毕又遮住同 URL 的插件 MCP。调用方据此继续轮询。
   */
  claudeAiLoaded: boolean;
  /** Nama konektor claude.ai berstatus `needs-auth`. */
  unauthenticated: string[];
}

function isClaudeAiConnector(entry: { scope?: unknown; config?: unknown }): boolean {
  const configType =
    typeof entry.config === "object" && entry.config !== null
      ? (entry.config as { type?: unknown }).type
      : undefined;
  return entry.scope === "claudeai" || configType === "claudeai-proxy";
}

/**
 * Status konektor claude.ai dari balasan `mcp_status`. `null` bila baris bukan balasan itu
 * (baris lain di stream diabaikan pemanggil).
 */
export function parseClaudeAiConnectorStatus(line: string): ClaudeAiConnectorStatus | null {
  let data: unknown;
  try {
    data = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const d = data as { type?: unknown; response?: unknown };
  if (d.type !== "control_response") return null;
  const outer = d.response as { request_id?: unknown; response?: unknown } | undefined;
  if (typeof outer !== "object" || outer === null) return null;
  if (outer.request_id !== CLAUDE_MCP_STATUS_REQUEST_ID) return null;
  const body = outer.response as { mcpServers?: unknown } | undefined;
  if (typeof body !== "object" || body === null || !Array.isArray(body.mcpServers)) {
    return { claudeAiLoaded: false, unauthenticated: [] };
  }

  let claudeAiLoaded = false;
  const unauthenticated: string[] = [];
  for (const entry of body.mcpServers) {
    if (typeof entry !== "object" || entry === null) continue;
    const r = entry as { name?: unknown; status?: unknown; scope?: unknown; config?: unknown };
    if (!isClaudeAiConnector(r)) continue;
    claudeAiLoaded = true;
    if (typeof r.name !== "string" || r.name.length === 0 || r.status !== "needs-auth") continue;
    if (!unauthenticated.includes(r.name)) unauthenticated.push(r.name);
  }
  return { claudeAiLoaded, unauthenticated };
}

/** Nilai `--settings` yang memblokir server MCP per nama; `null` bila daftar kosong. */
export function claudeDeniedMcpSettings(names: readonly string[]): string | null {
  if (names.length === 0) return null;
  return JSON.stringify({ deniedMcpServers: names.map((serverName) => ({ serverName })) });
}
