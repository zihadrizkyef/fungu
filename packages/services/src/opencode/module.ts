/**
 * opencode-service module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const opencodeServiceModule = {
  id: "opencode-service",
  requires: ["opencode", "services", "shared"],
  provides: ["opencode-service"],
  publicEntrypoints: ["index.ts", "contract.ts", "node.ts"],
} as const;
