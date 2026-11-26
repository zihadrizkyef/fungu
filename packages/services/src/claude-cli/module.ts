/**
 * claude-cli-service module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const claudeCliServiceModule = {
  id: "claude-cli-service",
  requires: ["claude-cli", "services", "shared"],
  provides: ["claude-cli-service"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
