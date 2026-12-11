/**
 * Jembatan Qwen ke v4 (`resolveInteraction`, stop, `switchCollaborationMode`). Isinya dibuat oleh
 * factory bersama `external-engine/interactionBridge.ts` dengan prefiks interaksi Qwen
 * (`qwen:`), sama seperti engine lain — tidak ada logika khusus di sini.
 */
import { QWEN_CLI_INTERACTION_PREFIX } from "@zcode/shared/qwen-cli";
import { createEngineInteractionBridge } from "../external-engine/index.js";

const bridge = createEngineInteractionBridge(QWEN_CLI_INTERACTION_PREFIX);

export const registerQwenInteraction = bridge.registerInteraction;
/** `true` when the interaction belongs to a Qwen chat and the answer was delivered. */
export const resolveQwenInteraction = bridge.resolveInteraction;
export const registerQwenStop = bridge.registerStop;
/** `true` when a Qwen chat owns the session's turn and was asked to stop. */
export const stopQwenTurn = bridge.stopTurn;
export const registerQwenModeSync = bridge.registerModeSync;
/** `true` when this session has a Qwen controller that takes the mode. */
export const syncQwenLivePermissionMode = bridge.syncLivePermissionMode;
