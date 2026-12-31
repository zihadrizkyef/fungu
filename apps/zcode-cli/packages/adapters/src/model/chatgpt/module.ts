/**
 * chatgpt-adapter module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const chatgptAdapterModule = {
  id: "chatgpt-adapter",
  requires: ["chatgpt", "provider", "shared", "zcode-cli"],
  provides: ["chatgpt-adapter"],
  publicEntrypoints: ["contract.ts", "chatgpt-error.ts", "chatgpt-fetch.ts"],
} as const;
