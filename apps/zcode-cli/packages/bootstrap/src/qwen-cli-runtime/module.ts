/**
 * qwen-cli-runtime module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const qwenCliRuntimeModule = {
  id: "qwen-cli-runtime",
  requires: ["acp", "acp-engine", "qwen-cli", "external-engine", "shared", "zcode-cli"],
  provides: ["qwen-cli-runtime"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
