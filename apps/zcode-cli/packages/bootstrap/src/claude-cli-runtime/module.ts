/**
 * claude-cli-runtime module manifest (architecture-governance managed module).
 * Layer: adapters. Keep `requires` in sync with architecture-policy.yaml.
 */
export const claudeCliRuntimeModule = {
  id: "claude-cli-runtime",
  requires: ["claude-cli", "external-engine", "shared", "zcode-cli"],
  provides: ["claude-cli-runtime"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
