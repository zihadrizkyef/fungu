/**
 * Process-wide registries that let v4 commands reach a live Claude chat:
 * - permission answers (`resolveInteraction`) keyed by interaction id (`claude:` prefix);
 * - stop requests keyed by session id;
 * - permission-mode switches (`switchCollaborationMode`) keyed by session id.
 * One zcode-cli process holds many sessions, so entries are keyed, never singletons.
 */
import { CLAUDE_INTERACTION_PREFIX } from "@zcode/shared/claude-cli";
import type { SessionId } from "@zcode/contracts";
import type { ClaudeInteractionAnswer } from "./contract.js";

type Responder = (answer: ClaudeInteractionAnswer) => void;
type PermissionModeSync = (mode: string) => void;

const responders = new Map<string, Responder>();
const stoppers = new Map<SessionId, () => void>();
const permissionModeSyncs = new Map<SessionId, PermissionModeSync>();

export function registerClaudeInteraction(interactionId: string, responder: Responder): () => void {
  responders.set(interactionId, responder);
  return () => {
    if (responders.get(interactionId) === responder) responders.delete(interactionId);
  };
}

/**
 * Called by the `resolveInteraction` handler. Returns `true` when the interaction belongs to a
 * Claude chat and the answer was delivered; the caller must then skip the upstream broker.
 */
export function resolveClaudeInteraction(
  interactionId: string,
  answer: ClaudeInteractionAnswer,
): boolean {
  if (!interactionId.startsWith(CLAUDE_INTERACTION_PREFIX)) return false;
  const responder = responders.get(interactionId);
  if (!responder) return false;
  responder(answer);
  return true;
}

export function registerClaudeStop(sessionId: SessionId, stop: () => void): () => void {
  stoppers.set(sessionId, stop);
  return () => {
    if (stoppers.get(sessionId) === stop) stoppers.delete(sessionId);
  };
}

/** Called by the v4 `stop` handler. `true` when a Claude chat owns the session. */
export function stopClaudeTurn(sessionId: SessionId): boolean {
  const stop = stoppers.get(sessionId);
  if (!stop) return false;
  stop();
  return true;
}

/**
 * Controller milik sesi mendaftarkan cara menerapkan mode composer ke proses `claude` yang
 * sedang hidup. `switchCollaborationMode` dari UI/ekstensi memakai ini supaya ganti permission
 * di tengah run langsung sampai ke CLI (docs/fungu/claude-subscription.md §4).
 */
export function registerClaudePermissionModeSync(
  sessionId: SessionId,
  sync: PermissionModeSync,
): () => void {
  permissionModeSyncs.set(sessionId, sync);
  return () => {
    if (permissionModeSyncs.get(sessionId) === sync) permissionModeSyncs.delete(sessionId);
  };
}

/** `true` bila sesi ini punya proses Claude hidup yang menerima perubahan mode. */
export function syncClaudeLivePermissionMode(sessionId: SessionId, mode: string): boolean {
  const sync = permissionModeSyncs.get(sessionId);
  if (!sync) return false;
  sync(mode);
  return true;
}
