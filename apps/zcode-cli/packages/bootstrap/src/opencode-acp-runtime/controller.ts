/**
 * Per-session owner of the opencode process. `input-facade` calls `admit` for prompts whose
 * model selection uses provider `opencode-acp`; everything else keeps the ZCode runtime path.
 *
 * TODO(T9): the held-prompt queue (`createExternalPromptQueue`) and "send now" are not wired
 * yet; a prompt admitted while a turn is running is rejected by the session until then.
 * TODO(T10): cross-engine catch-up (`contextPrefix`) and `runtimeCatchUp` land in T10.
 */
import { OPENCODE_PROVIDER_ID, opencodePolicyFromSessionMode } from "@zcode/shared/opencode";
import type {
  ExternalEngineController,
  ExternalEngineControllerDeps,
  ExternalEngineSelection,
} from "../external-engine/index.js";
import { registerOpencodeModeSync } from "./interactionBridge.js";
import { OpencodeAcpSession, type OpencodeSessionOptions } from "./opencodeSession.js";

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
          module: "bootstrap.opencode_acp_runtime",
          opencodeSessionId,
        });
      },
    });
    return session;
  };

  // `switchCollaborationMode`: the policy applies to the next permission request at once (no
  // respawn). The agent mode (`build`/`plan`) still lands on the next turn.
  const releaseModeSync = registerOpencodeModeSync(deps.sessionId, (mode) => {
    session?.setPolicy(opencodePolicyFromSessionMode(mode));
  });

  return {
    handles: (selection): selection is ExternalEngineSelection =>
      selection?.providerId === OPENCODE_PROVIDER_ID,
    admit: async (input, selection, mode, options) => {
      const current = ensureSession();
      // `undefined` = mode absent: keep the default (ask) policy.
      if (mode !== undefined) current.setPolicy(opencodePolicyFromSessionMode(mode));
      return current.admitPrompt(input, { ...options, model: selection.modelId });
    },
    // TODO(T9): queue ownership.
    ownsPendingInput: () => false,
    discardPendingInput: async () => false,
    // TODO(T10): opencode turns the ZCode runtime has not seen.
    runtimeCatchUp: async () => undefined,
    close: async () => {
      releaseModeSync();
      await session?.close();
      session = null;
    },
  };
}
