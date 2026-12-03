// Fungu: konektor claude.ai needs-auth menutupi MCP plugin ber-URL sama di `claude -p`
// (docs/fungu/claude-mcp-konektor.md). Regresi: tool plugin sera-scrum:sera-app hilang di Fungu.
import { describe, expect, it } from "vitest";
import {
  CLAUDE_MCP_STATUS_REQUEST_ID,
  buildClaudeChatArgs,
  parseUnauthenticatedClaudeAiConnectors,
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

describe("parseUnauthenticatedClaudeAiConnectors", () => {
  it("returns only claude.ai connectors that need auth", () => {
    const line = statusLine([
      { name: "claude.ai Sera-App", status: "needs-auth", scope: "claudeai" },
      { name: "claude.ai SeraJejak", status: "pending", scope: "claudeai" },
      { name: "plugin:engineering:datadog", status: "needs-auth", scope: "dynamic" },
      { name: "claude.ai Proxy", status: "needs-auth", config: { type: "claudeai-proxy" } },
    ]);
    expect(parseUnauthenticatedClaudeAiConnectors(line)).toEqual([
      "claude.ai Sera-App",
      "claude.ai Proxy",
    ]);
  });

  it("ignores other stream lines", () => {
    expect(parseUnauthenticatedClaudeAiConnectors('{"type":"system"}')).toBeNull();
    expect(parseUnauthenticatedClaudeAiConnectors("not json")).toBeNull();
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
