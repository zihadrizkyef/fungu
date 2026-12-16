/**
 * claude-agent manifest modul (managed module architecture-governance).
 * Layer: adapters (`node.ts` menyentuh filesystem; sisanya murni).
 * Keep `requires` in sync with architecture-policy.yaml.
 */
export const claudeAgentModule = {
  id: "claude-agent",
  requires: ["claude-cli", "shared"],
  provides: ["claude-agent"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
