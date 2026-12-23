/** Contoh pemakaian: pane mendaftarkan cara stop selama gilirannya bisa dihentikan. */
import type { ChatPanelEscapeController } from "./contract.js";

export function exampleRegisterStop(
  controller: ChatPanelEscapeController,
  sessionId: string,
  stop: () => void,
): () => void {
  return controller.registerStopTarget({ sessionId, stop });
}
