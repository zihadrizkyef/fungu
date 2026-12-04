// Fungu: konektor claude.ai needs-auth menutupi MCP plugin ber-URL sama di `claude -p`
// (docs/fungu/claude-mcp-konektor.md). Regresi: tool plugin sera-scrum:sera-app hilang di Fungu.
import { describe, expect, it } from "vitest";
import {
  CLAUDE_MCP_STATUS_REQUEST_ID,
  buildClaudeChatArgs,
  parseClaudeAiConnectorStatus,
} from "@zcode/shared/claude-cli";

const statusLine = (mcpServers: unknown[]): string =>
  JSON.stringify({
    type: "control_response",
    response: {
      subtype: "success",
      request_id: CLAUDE_MCP_STATUS_REQUEST_ID,
      response: { mcpServers },
    },
  });

describe("parseClaudeAiConnectorStatus", () => {
  it("returns only claude.ai connectors that need auth", () => {
    const line = statusLine([
      { name: "claude.ai Sera-App", status: "needs-auth", scope: "claudeai" },
      { name: "claude.ai SeraJejak", status: "pending", scope: "claudeai" },
      { name: "plugin:engineering:datadog", status: "needs-auth", scope: "dynamic" },
      { name: "claude.ai Proxy", status: "needs-auth", config: { type: "claudeai-proxy" } },
    ]);
    expect(parseClaudeAiConnectorStatus(line)).toEqual({
      claudeAiLoaded: true,
      unauthenticated: ["claude.ai Sera-App", "claude.ai Proxy"],
    });
  });

  // Regresi race: balasan pertama belum memuat konektor claude.ai; probe harus bertanya lagi.
  it("reports the claude.ai list as not loaded when no claude.ai entry exists yet", () => {
    const line = statusLine([
      { name: "plugin:sera-scrum:sera-app", status: "pending", scope: "dynamic" },
    ]);
    expect(parseClaudeAiConnectorStatus(line)).toEqual({
      claudeAiLoaded: false,
      unauthenticated: [],
    });
  });

  it("ignores other stream lines", () => {
    expect(parseClaudeAiConnectorStatus('{"type":"system"}')).toBeNull();
    expect(parseClaudeAiConnectorStatus("not json")).toBeNull();
  });
});

describe("buildClaudeChatArgs deniedMcpServers", () => {
  it("adds --settings with deniedMcpServers only when the list is non-empty", () => {
    expect(buildClaudeChatArgs({ deniedMcpServers: [] })).not.toContain("--settings");
    const args = buildClaudeChatArgs({ deniedMcpServers: ["claude.ai Sera-App"] });
    expect(JSON.parse(args[args.indexOf("--settings") + 1] ?? "")).toEqual({
      deniedMcpServers: [{ serverName: "claude.ai Sera-App" }],
    });
  });
});
