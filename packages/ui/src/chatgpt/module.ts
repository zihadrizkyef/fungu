/**
 * chatgpt-ui module manifest (architecture-governance managed module).
 * Layer: ui. Keep `requires` in sync with architecture-policy.yaml.
 */
export const chatGptUiModule = {
  id: "chatgpt-ui",
  requires: ["chatgpt", "shared", "ui"],
  provides: ["chatgpt-ui"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
