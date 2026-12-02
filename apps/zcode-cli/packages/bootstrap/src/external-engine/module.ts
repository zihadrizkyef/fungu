/**
 * external-engine module manifest (architecture-governance managed module).
 * Layer: app. Keep `requires` in sync with architecture-policy.yaml.
 */
export const externalEngineModule = {
  id: "external-engine",
  requires: ["zcode-cli"],
  provides: ["external-engine"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
