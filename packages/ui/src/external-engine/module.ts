/**
 * external-engine UI module manifest (architecture-governance managed module).
 * Layer: ui. Keep `requires` in sync with architecture-policy.yaml.
 */
export const externalEngineUiModule = {
  id: "external-engine-ui",
  requires: ["claude-cli", "opencode", "qwen-cli", "shared", "ui"],
  provides: ["external-engine-ui"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
