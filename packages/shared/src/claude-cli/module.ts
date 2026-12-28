/**
 * claude-cli module manifest (architecture-governance managed module).
 * Layer: domain (pure). Keep `requires` in sync with architecture-policy.yaml.
 */
export const claudeCliModule = {
  id: "claude-cli",
  requires: ["chat-image-hint"],
  provides: ["claude-cli"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
