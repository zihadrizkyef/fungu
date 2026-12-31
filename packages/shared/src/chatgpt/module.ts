/**
 * chatgpt module manifest (architecture-governance managed module).
 * Layer: adapters. Pure types and constants. Keep `requires` in sync with architecture-policy.yaml.
 */
export const chatgptModule = {
  id: "chatgpt",
  requires: [],
  provides: ["chatgpt"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
