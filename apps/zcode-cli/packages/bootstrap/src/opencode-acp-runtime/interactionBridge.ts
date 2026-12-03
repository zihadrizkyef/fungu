/**
 * Jembatan opencode ke v4 (`resolveInteraction`, stop, `switchCollaborationMode`). Isinya dibuat
 * oleh factory bersama `external-engine/interactionBridge.ts`; nama ekspor di sini tetap untuk
 * pemanggil opencode yang sudah ada.
 *
 * T8 wired permission answers and live mode switches. T9 uses the stop registry for the stop
 * button and for send-now preemption (the held-prompt queue itself lives in the controller).
 */
import { OPENCODE_INTERACTION_PREFIX } from "@zcode/shared/opencode";
import { createEngineInteractionBridge } from "../external-engine/index.js";

const bridge = createEngineInteractionBridge(OPENCODE_INTERACTION_PREFIX);

export const registerOpencodeInteraction = bridge.registerInteraction;
/** `true` when the interaction belongs to an opencode chat and the answer was delivered. */
export const resolveOpencodeInteraction = bridge.resolveInteraction;
export const registerOpencodeStop = bridge.registerStop;
/** `true` when an opencode chat owns the session's turn and was asked to stop. */
export const stopOpencodeTurn = bridge.stopTurn;
export const registerOpencodeModeSync = bridge.registerModeSync;
/** `true` when this session has an opencode controller that takes the mode. */
export const syncOpencodeLivePermissionMode = bridge.syncLivePermissionMode;
