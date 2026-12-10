/**
 * Manifest modul qwen-cli (managed module architecture-governance).
 * Layer: adapters (hari ini seluruhnya murni; IO proses/file menyusul di `node.ts`, Q5).
 * Keep `requires` in sync with architecture-policy.yaml.
 */
export const qwenCliModule = {
  id: "qwen-cli",
  requires: ["claude-cli", "shared"],
  provides: ["qwen-cli"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
