/**
 * Per-session owner of the opencode process. `input-facade` calls `admit` for prompts whose
 * model selection uses provider `opencode-acp`; everything else keeps the ZCode runtime path.
 *
 * Admission (docs/fungu/opencode-subscription.md §6): idle -> start; busy -> queue (default),
 * send-now (preempt) or guide. ACP cannot insert input into a running turn, so `guide` is held
 * like `queue`. The generic `createExternalPromptQueue` owns the `TurnSteer*` event order.
 *
 * TODO(T10): cross-engine catch-up (`contextPrefix`) and `runtimeCatchUp` land in T10.
 */
import { OPENCODE_PROVIDER_ID, opencodePolicyFromSessionMode } from "@zcode/shared/opencode";
import {
  createExternalPromptQueue,
  externalAttachmentMetas,
  saveExternalUserMessage,
  type ExternalEngineController,
  type ExternalEngineControllerDeps,
  type ExternalEngineSelection,
} from "../external-engine/index.js";
import { registerOpencodeModeSync } from "./interactionBridge.js";
import {
  OPENCODE_AGENT_NAME,
  OpencodeAcpSession,
  type OpencodeSessionOptions,
} from "./opencodeSession.js";

const LOG_MODULE = "bootstrap.opencode_acp_runtime";

/** Frozen at admission time: the selection and the session mode the held turn will run with. */
interface OpencodeQueuePayload {
  selection: ExternalEngineSelection;
  mode: string | undefined;
}

/** Test seams; the engine passes none, so production always starts the real `opencode acp`. */
export interface OpencodeControllerSeams {
  start?: OpencodeSessionOptions["start"];
}

export function createOpencodeController(
  deps: ExternalEngineControllerDeps,
  seams: OpencodeControllerSeams = {},
): ExternalEngineController {
  let session: OpencodeAcpSession | null = null;

  const ensureSession = (): OpencodeAcpSession => {
    if (session) return session;
    session = new OpencodeAcpSession({
      sessionId: deps.sessionId,
      workingDirectory: deps.workingDirectory,
      ...(deps.env ? { env: deps.env } : {}),
      ...(seams.start ? { start: seams.start } : {}),
      traceContext: deps.traceContext,
      appendEvent: deps.appendEvent,
      readProjection: deps.readProjection,
      sessionStore: deps.sessionStore,
      logger: deps.logger,
      onOpencodeSessionId: (opencodeSessionId) => {
        // TODO(T10): persist as `fungu:opencode-session-id` and resume with `session/load`.
        deps.logger.info("opencode session created", {
          module: LOG_MODULE,
          opencodeSessionId,
        });
      },
    });
    return session;
  };

  const queue = createExternalPromptQueue<OpencodeQueuePayload>({
    sessionId: deps.sessionId,
    traceContext: deps.traceContext,
    appendEvent: deps.appendEvent,
    logger: deps.logger,
    logModule: LOG_MODULE,
    runner: {
      busy: () => session?.busy ?? false,
      idle: () => session?.idle ?? Promise.resolve(),
      stopTurn: () => session?.stopTurn(),
      activeTurnId: () => session?.activeTurnId,
      lastTurnId: () => session?.lastTurnId,
      startTurn: async (input, payload, options) => {
        const current = ensureSession();
        // `undefined` = mode absent: keep the live policy, never silently downgrade or upgrade.
        if (payload.mode !== undefined) {
          current.setPolicy(opencodePolicyFromSessionMode(payload.mode));
        }
        return current.admitPrompt(input, {
          ...options,
          model: payload.selection.modelId,
        });
      },
      persistDrainedMessage: async (input, options, messageId) => {
        const store = deps.sessionStore;
        if (!store) return;
        await saveExternalUserMessage(store, {
          agentName: OPENCODE_AGENT_NAME,
          sessionId: deps.sessionId,
          messageId,
          createdAt: Date.now(),
          text: input,
          attachments: externalAttachmentMetas(options.attachments ?? []),
        });
      },
    },
  });

  // `switchCollaborationMode`: the policy applies to the next permission request at once (no
  // respawn); held items run with the newest mode.
  const releaseModeSync = registerOpencodeModeSync(deps.sessionId, (mode) => {
    session?.setPolicy(opencodePolicyFromSessionMode(mode));
    queue.updatePayloads((payload) => ({ ...payload, mode }));
  });

  return {
    handles: (selection): selection is ExternalEngineSelection =>
      selection?.providerId === OPENCODE_PROVIDER_ID,
    admit: (input, selection, mode, options) =>
      queue.admit(input, { selection, mode }, options),
    ownsPendingInput: (pendingInputId) => queue.owns(pendingInputId),
    discardPendingInput: (pendingInputId, reason) => queue.discard(pendingInputId, reason),
    // TODO(T10): opencode turns the ZCode runtime has not seen.
    runtimeCatchUp: async () => undefined,
    close: async () => {
      releaseModeSync();
      await session?.close();
      session = null;
    },
  };
}
