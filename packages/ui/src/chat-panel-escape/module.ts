/** Manifes modul chat-panel-escape; `requires` harus sama dengan architecture-policy.yaml. */
export const chatPanelEscapeModule = {
  id: "chat-panel-escape",
  requires: ["ui"],
  provides: ["chat-panel-escape"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
