/**
 * claude-agent-model module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml (the checker verifies both).
 */
export const claudeAgentModelModule = {
  id: "claude-agent-model",
  requires: ["claude-agent", "claude-cli", "zcode-cli"],
  provides: ["claude-agent-model"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
