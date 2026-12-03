/**
 * Jembatan Claude CLI ke v4 (`resolveInteraction`, stop, `switchCollaborationMode`). Isinya
 * dibuat oleh factory bersama `external-engine/interactionBridge.ts`; nama ekspor di sini tetap
 * untuk pemanggil Claude yang sudah ada.
 */
import { CLAUDE_INTERACTION_PREFIX } from "@zcode/shared/claude-cli";
import { createEngineInteractionBridge } from "../external-engine/index.js";

const bridge = createEngineInteractionBridge(CLAUDE_INTERACTION_PREFIX);

export const registerClaudeInteraction = bridge.registerInteraction;
/**
 * Called by the `resolveInteraction` handler. Returns `true` when the interaction belongs to a
 * Claude chat and the answer was delivered; the caller must then skip the upstream broker.
 */
export const resolveClaudeInteraction = bridge.resolveInteraction;
export const registerClaudeStop = bridge.registerStop;
/** Called by the v4 `stop` handler. `true` when a Claude chat owns the session. */
export const stopClaudeTurn = bridge.stopTurn;
/**
 * Controller milik sesi mendaftarkan cara menerapkan mode composer ke proses `claude` yang
 * sedang hidup. `switchCollaborationMode` dari UI/ekstensi memakai ini supaya ganti permission
 * di tengah run langsung sampai ke CLI (docs/fungu/claude-subscription.md §4).
 */
export const registerClaudePermissionModeSync = bridge.registerModeSync;
/** `true` bila sesi ini punya proses Claude hidup yang menerima perubahan mode. */
export const syncClaudeLivePermissionMode = bridge.syncLivePermissionMode;
