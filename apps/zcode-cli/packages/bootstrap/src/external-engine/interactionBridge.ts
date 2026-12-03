/**
 * Process-wide registries that let v4 commands reach a live engine chat:
 * - permission answers (`resolveInteraction`) keyed by interaction id, only for ids that carry
 *   the engine's own prefix;
 * - stop requests keyed by session id;
 * - permission-mode switches (`switchCollaborationMode`) keyed by session id.
 * One zcode-cli process holds many sessions, so entries are keyed, never singletons.
 *
 * Satu factory dipakai semua mesin luar (Claude CLI, opencode). Tiap pemanggil membuat instance
 * sendiri dengan prefix interaksinya, jadi Map tidak dibagi antar mesin.
 */
import type { SessionId } from "@zcode/contracts";
import type { ExternalEngineInteractionAnswer } from "./contract.js";

type Responder = (answer: ExternalEngineInteractionAnswer) => void;
type ModeSync = (mode: string) => void;

export interface EngineInteractionBridge {
  registerInteraction(interactionId: string, responder: Responder): () => void;
  /** `true` when the interaction id has this engine's prefix and an answer was delivered. */
  resolveInteraction(interactionId: string, answer: ExternalEngineInteractionAnswer): boolean;
  registerStop(sessionId: SessionId, stop: () => void): () => void;
  /** `true` when a chat of this engine owns the session and was asked to stop. */
  stopTurn(sessionId: SessionId): boolean;
  registerModeSync(sessionId: SessionId, sync: ModeSync): () => void;
  /** `true` when this session has a live process of this engine that takes the mode. */
  syncLivePermissionMode(sessionId: SessionId, mode: string): boolean;
}

export function createEngineInteractionBridge(interactionPrefix: string): EngineInteractionBridge {
  const responders = new Map<string, Responder>();
  const stoppers = new Map<SessionId, () => void>();
  const modeSyncs = new Map<SessionId, ModeSync>();

  return {
    registerInteraction(interactionId, responder) {
      responders.set(interactionId, responder);
      return () => {
        if (responders.get(interactionId) === responder) responders.delete(interactionId);
      };
    },
    resolveInteraction(interactionId, answer) {
      if (!interactionId.startsWith(interactionPrefix)) return false;
      const responder = responders.get(interactionId);
      if (!responder) return false;
      responder(answer);
      return true;
    },
    registerStop(sessionId, stop) {
      stoppers.set(sessionId, stop);
      return () => {
        if (stoppers.get(sessionId) === stop) stoppers.delete(sessionId);
      };
    },
    stopTurn(sessionId) {
      const stop = stoppers.get(sessionId);
      if (!stop) return false;
      stop();
      return true;
    },
    registerModeSync(sessionId, sync) {
      modeSyncs.set(sessionId, sync);
      return () => {
        if (modeSyncs.get(sessionId) === sync) modeSyncs.delete(sessionId);
      };
    },
    syncLivePermissionMode(sessionId, mode) {
      const sync = modeSyncs.get(sessionId);
      if (!sync) return false;
      sync(mode);
      return true;
    },
  };
}
