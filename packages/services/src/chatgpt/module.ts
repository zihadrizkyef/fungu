/**
 * chatgpt-service module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const chatgptServiceModule = {
  id: "chatgpt-service",
  requires: ["chatgpt", "credential-security", "services", "shared"],
  provides: ["chatgpt-service"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
