/**
 * qwen-cli-engine UI module manifest (architecture-governance managed module).
 * Layer: ui. Keep `requires` in sync with architecture-policy.yaml.
 */
export const qwenCliEngineModule = {
  id: "qwen-cli-engine",
  requires: ["external-engine-ui", "qwen-cli", "shared", "ui"],
  provides: ["qwen-cli-engine"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
