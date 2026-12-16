/**
 * claude-subscription UI module manifest (architecture-governance managed module).
 * Layer: ui. Keep `requires` in sync with architecture-policy.yaml.
 */
export const claudeSubscriptionModule = {
  id: "claude-subscription",
  requires: ["claude-agent", "claude-cli", "external-engine-ui", "shared", "ui"],
  provides: ["claude-subscription"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
