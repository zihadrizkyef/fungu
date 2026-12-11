/**
 * qwen-cli-service module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const qwenCliServiceModule = {
  id: "qwen-cli-service",
  requires: ["qwen-cli", "services", "shared"],
  provides: ["qwen-cli-service"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
