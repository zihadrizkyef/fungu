/**
 * claude-agent-service module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const claudeAgentServiceModule = {
  id: "claude-agent-service",
  requires: ["claude-agent", "claude-cli", "claude-cli-service", "services", "shared"],
  provides: ["claude-agent-service"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
