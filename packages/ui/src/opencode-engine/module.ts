/**
 * opencode-engine UI module manifest (architecture-governance managed module).
 * Layer: ui. Keep `requires` in sync with architecture-policy.yaml.
 */
export const opencodeEngineModule = {
  id: "opencode-engine",
  requires: ["claude-cli", "external-engine-ui", "opencode", "shared", "ui"],
  provides: ["opencode-engine"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
