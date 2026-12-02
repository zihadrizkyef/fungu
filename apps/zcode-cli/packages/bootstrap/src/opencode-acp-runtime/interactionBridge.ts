/**
 * Process-wide registries that let v4 commands reach a live opencode chat:
 * - permission answers (`resolveInteraction`) keyed by interaction id (`opencode:` prefix);
 * - stop requests keyed by session id;
 * - permission-mode switches (`switchCollaborationMode`) keyed by session id.
 * One zcode-cli process holds many sessions, so entries are keyed, never singletons.
 *
 * TODO(T8): permission dialogs and mode policies. The registries exist now so the engine's v4
 * hooks are wired; until T8 no opencode interaction is ever emitted, so `resolve` always misses.
 * TODO(T9): queue / send-now routing. The stop registry only implements the basic stop button.
 */
import { OPENCODE_INTERACTION_PREFIX } from "@zcode/shared/opencode";
import type { SessionId } from "@zcode/contracts";
import type { ExternalEngineInteractionAnswer } from "../external-engine/index.js";

type Responder = (answer: ExternalEngineInteractionAnswer) => void;

const responders = new Map<string, Responder>();
const stoppers = new Map<SessionId, () => void>();
const modeSyncs = new Map<SessionId, (mode: string) => void>();

export function registerOpencodeInteraction(
  interactionId: string,
  responder: Responder,
): () => void {
  responders.set(interactionId, responder);
  return () => {
    if (responders.get(interactionId) === responder) responders.delete(interactionId);
  };
}

/** `true` when the interaction belongs to an opencode chat and the answer was delivered. */
export function resolveOpencodeInteraction(
  interactionId: string,
  answer: ExternalEngineInteractionAnswer,
): boolean {
  if (!interactionId.startsWith(OPENCODE_INTERACTION_PREFIX)) return false;
  const responder = responders.get(interactionId);
  if (!responder) return false;
  responder(answer);
  return true;
}

export function registerOpencodeStop(sessionId: SessionId, stop: () => void): () => void {
  stoppers.set(sessionId, stop);
  return () => {
    if (stoppers.get(sessionId) === stop) stoppers.delete(sessionId);
  };
}

/** `true` when an opencode chat owns the session's turn and was asked to stop. */
export function stopOpencodeTurn(sessionId: SessionId): boolean {
  const stop = stoppers.get(sessionId);
  if (!stop) return false;
  stop();
  return true;
}

export function registerOpencodeModeSync(
  sessionId: SessionId,
  sync: (mode: string) => void,
): () => void {
  modeSyncs.set(sessionId, sync);
  return () => {
    if (modeSyncs.get(sessionId) === sync) modeSyncs.delete(sessionId);
  };
}

/** `true` when this session has an opencode controller that takes the mode. */
export function syncOpencodeLivePermissionMode(sessionId: SessionId, mode: string): boolean {
  const sync = modeSyncs.get(sessionId);
  if (!sync) return false;
  sync(mode);
  return true;
}
