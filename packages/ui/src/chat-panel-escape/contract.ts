/** Fungu: Esc di panel chat mengambang, tekan = tutup, tahan = stop (docs/fungu/esc-panel-chat.md). */
export interface ChatPanelStopTarget {
  sessionId: string;
  stop(): void;
}

export interface ChatPanelEscapeController {
  /** Didaftarkan pane selama gilirannya bisa dihentikan; kembaliannya melepas target. */
  registerStopTarget(target: ChatPanelStopTarget): () => void;
  /** True selama Esc ditahan menuju stop. */
  isHolding(): boolean;
  subscribe(listener: () => void): () => void;
}
