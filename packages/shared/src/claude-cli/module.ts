/**
 * claude-cli module manifest (architecture-governance managed module).
 * Layer: domain. When changing `requires`, update architecture-policy.yaml too (the checker verifies both match).
 */
export const claudeCliModule = {
  id: "claude-cli",
  requires: [],
  provides: ["claude-cli"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
