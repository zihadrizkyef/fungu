/**
 * opencode-acp-runtime module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const opencodeAcpRuntimeModule = {
  id: "opencode-acp-runtime",
  requires: ["acp", "acp-engine", "opencode", "external-engine", "shared", "zcode-cli"],
  provides: ["opencode-acp-runtime"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
