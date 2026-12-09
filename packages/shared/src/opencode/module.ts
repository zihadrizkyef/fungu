/**
 * opencode module manifest (architecture-governance managed module).
 * Layer: adapters (node.ts spawns the process, T4; the rest is pure). Keep `requires` in sync
 * with architecture-policy.yaml.
 */
export const opencodeModule = {
  id: "opencode",
  requires: ["acp", "claude-cli"],
  provides: ["opencode"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
