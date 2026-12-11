/**
 * Manifest modul qwen-cli (managed module architecture-governance).
 * Layer: adapters (`node.ts` men-spawn proses, Q5; sisanya murni).
 * Keep `requires` in sync with architecture-policy.yaml.
 */
export const qwenCliModule = {
  id: "qwen-cli",
  requires: ["acp", "claude-cli", "shared"],
  provides: ["qwen-cli"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
