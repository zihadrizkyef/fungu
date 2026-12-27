/** Manifes modul prompt-markdown; `requires` harus sama dengan architecture-policy.yaml. */
export const promptMarkdownModule = {
  id: "prompt-markdown",
  requires: ["ui"],
  provides: ["prompt-markdown"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
