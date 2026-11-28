/**
 * auto-retry UI module manifest (architecture-governance managed module).
 * Layer: ui. Keep `requires` in sync with architecture-policy.yaml.
 * Spec: docs/fungu/auto-retry-error.md
 */
export const autoRetryModule = {
  id: "auto-retry",
  requires: ["shared", "ui"],
  provides: ["auto-retry"],
  publicEntrypoints: ["index.ts"],
} as const;
