/**
 * Per-session owner of the opencode process. `input-facade` calls `admit` for prompts whose
 * model selection uses provider `opencode-acp`; everything else keeps the ZCode runtime path.
 *
 * Admission (docs/fungu/opencode-subscription.md): idle -> start; busy -> queue / send-now via
 * the generic `createExternalPromptQueue` (ACP cannot steer a running turn, so `guide` queues).
 */
import {
  OPENCODE_PROVIDER_ID,
  opencodePolicyFromSessionMode,
} from "@zcode/shared/opencode";
import {
  createExternalPromptQueue,
  externalAttachmentMetas,
  saveExternalUserMessage,
  type ExternalEngineController,
  type ExternalEngineControllerDeps,
  type ExternalEngineSelection,
} from "../external-engine/index.js";
import { buildOpencodeCatchUp, buildOpencodeRuntimeCatchUp } from "./contextCatchUp.js";
import { registerOpencodeModeSync } from "./interactionBridge.js";
import {
  OPENCODE_AGENT_NAME,
  OpencodeAcpSession,
  type OpencodeSessionOptions,
} from "./opencodeSession.js";
import { readStoredOpencodeSession, writeStoredOpencodeSession } from "./sessionResume.js";

const LOG_MODULE = "bootstrap.opencode_acp_runtime";

interface QueuePayload {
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
  // Turns older than this moment were hydrated into the ZCode runtime on cold resume.
  const runtimeSeenUntil = Date.now();

  const ensureSession = async (): Promise<OpencodeAcpSession> => {
    if (session) return session;
    const stored = await readStoredOpencodeSession(deps.sessionStore, deps.sessionId);
    session = new OpencodeAcpSession({
      sessionId: deps.sessionId,
      workingDirectory: deps.workingDirectory,
      resumeSessionId: stored?.opencodeSessionId ?? null,
      ...(deps.env ? { env: deps.env } : {}),
      ...(seams.start ? { start: seams.start } : {}),
      traceContext: deps.traceContext,
      appendEvent: deps.appendEvent,
      readProjection: deps.readProjection,
      sessionStore: deps.sessionStore,
      logger: deps.logger,
      onOpencodeSessionId: (opencodeSessionId) => {
        void writeStoredOpencodeSession(deps.sessionStore, deps.sessionId, {
          opencodeSessionId,
        }).catch((error: unknown) =>
          deps.logger.warn("opencode session id persistence failed", {
            module: LOG_MODULE,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      },
    });
    return session;
  };

  const queue = createExternalPromptQueue<QueuePayload>({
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
        const current = await ensureSession();
        // `undefined` = mode absent: keep the live policy, never silently downgrade or upgrade.
        if (payload.mode !== undefined) current.setPolicy(opencodePolicyFromSessionMode(payload.mode));
        const contextPrefix = await buildOpencodeCatchUp(
          deps.sessionStore,
          deps.sessionId,
          current.resumeFailed,
        );
        return current.admitPrompt(input, {
          ...options,
          ...(contextPrefix ? { contextPrefix } : {}),
          model: payload.selection.modelId,
        });
      },
      persistDrainedMessage: async (input, options, messageId) => {
        if (!deps.sessionStore) return;
        await saveExternalUserMessage(deps.sessionStore, {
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
    admit: (input, selection, mode, options) => queue.admit(input, { selection, mode }, options),
    ownsPendingInput: (pendingInputId) => queue.owns(pendingInputId),
    discardPendingInput: (pendingInputId, reason) => queue.discard(pendingInputId, reason),
    runtimeCatchUp: () =>
      buildOpencodeRuntimeCatchUp(deps.sessionStore, deps.sessionId, runtimeSeenUntil),
    close: async () => {
      releaseModeSync();
      await session?.close();
      session = null;
    },
  };
}
