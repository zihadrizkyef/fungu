import { createContext, useContext } from "react";
import type { ChatPanelEscapeController } from "./contract.js";

const ChatPanelEscapeContext = createContext<ChatPanelEscapeController | null>(null);

export const ChatPanelEscapeProvider = ChatPanelEscapeContext.Provider;

/** `null` di luar panel mengambang: Esc memakai perilaku stop biasa. */
export function useChatPanelEscape(): ChatPanelEscapeController | null {
  return useContext(ChatPanelEscapeContext);
}
