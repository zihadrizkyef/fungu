/**
 * fungu-theme module manifest (architecture-governance managed module).
 * Layer: ui. Keep `requires` in sync with architecture-policy.yaml.
 */
export const funguThemeModule = {
  id: "fungu-theme",
  requires: [],
  provides: ["fungu-theme"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
