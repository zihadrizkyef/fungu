/**
 * Per-session owner of the opencode process. `input-facade` calls `admit` for prompts whose
 * model selection uses provider `opencode-acp`; everything else keeps the ZCode runtime path.
 *
 * Admission (docs/fungu/opencode-subscription.md §6): idle -> start; busy -> queue (default),
 * send-now (preempt) or guide. ACP cannot insert input into a running turn, so `guide` is held
 * like `queue`. The generic `createExternalPromptQueue` owns the `TurnSteer*` event order.
 *
 * Resume and cross-engine catch-up (docs §7): the stored opencode id is loaded with
 * `session/load`; turns another engine answered since opencode's last turn are prepended via
 * `contextPrefix`, and `runtimeCatchUp()` returns opencode turns the ZCode runtime has not seen.
 */
import { OPENCODE_PROVIDER_ID, opencodePolicyFromSessionMode } from "@zcode/shared/opencode";
import {
  createExternalPromptQueue,
  createIdleReaper,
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

/** Proses `opencode acp` yang menganggur selama ini ditutup (docs/fungu/opencode-subscription.md §2). */
export const OPENCODE_IDLE_PROCESS_TIMEOUT_MS = 10 * 60_000;

/** Frozen at admission time: the selection and the session mode the held turn will run with. */
interface OpencodeQueuePayload {
  selection: ExternalEngineSelection;
  mode: string | undefined;
}

/** Test seams; the engine passes none, so production always starts the real `opencode acp`. */
export interface OpencodeControllerSeams {
  start?: OpencodeSessionOptions["start"];
  /** Override batas idle proses (test); default {@link OPENCODE_IDLE_PROCESS_TIMEOUT_MS}. */
  idleProcessTimeoutMs?: number;
}

export function createOpencodeController(
  deps: ExternalEngineControllerDeps,
  seams: OpencodeControllerSeams = {},
): ExternalEngineController {
  let session: OpencodeAcpSession | null = null;
  // Penutupan proses idle yang sedang berjalan; spawn baru menunggu dulu agar dua proses tidak
  // memakai id sesi yang sama bersamaan.
  let closing: Promise<void> = Promise.resolve();
  // Judul dari opencode diteruskan sekali per sesi Fungu. Flag hidup di controller (bukan di
  // proses), supaya tetap berlaku setelah penutup idle membuat proses baru.
  let sessionTitleForwarded = false;
  const onSessionTitle = (title: string): void => {
    if (sessionTitleForwarded || !deps.persistGeneratedTitle) return;
    sessionTitleForwarded = true;
    void deps.persistGeneratedTitle(title).catch((error: unknown) =>
      deps.logger.warn("opencode session title persistence failed", {
        module: LOG_MODULE,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  };
  // Turns older than this moment were hydrated into the ZCode runtime on cold resume.
  const runtimeSeenUntil = Date.now();

  const ensureSession = async (): Promise<OpencodeAcpSession> => {
    await closing;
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
      // Panel kanan subagent mesin luar (docs/fungu/subagent-panel-claude.md).
      openChildSession: deps.openChildSession,
      logger: deps.logger,
      onSessionTitle,
      onOpencodeSessionId: (opencodeSessionId) => {
        // Disimpan segera setelah `session/new` supaya proses baru bisa `session/load`.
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
        // Giliran baru (admission atau drain) membatalkan hitungan idle; sebelum await apa pun.
        idleReaper.clear();
        const current = await ensureSession();
        // `undefined` = mode absent: keep the live policy, never silently downgrade or upgrade.
        if (payload.mode !== undefined) {
          current.setPolicy(opencodePolicyFromSessionMode(payload.mode));
        }
        // Giliran yang dijawab mesin lain sejak giliran opencode terakhir; saat `session/load`
        // gagal, seluruh riwayat Fungu dikirim karena opencode kehilangan konteksnya.
        const contextPrefix = await buildOpencodeCatchUp(
          deps.sessionStore,
          deps.sessionId,
          current.resumeFailed,
        );
        const receipt = current.admitPrompt(input, {
          ...options,
          ...(contextPrefix ? { contextPrefix } : {}),
          model: payload.selection.modelId,
        });
        // Setiap giliran yang dimulai menghitung idle lagi setelah selesai.
        if (receipt.kind === "started") {
          const afterTurn = (): void => idleReaper.arm();
          void receipt.completion.then(afterTurn, afterTurn);
        }
        return receipt;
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
          ...(options.turnId ? { turnId: options.turnId } : {}),
          ...(options.inputId ? { sourceCommandId: options.inputId } : {}),
        });
      },
    },
  });

  // Penutup proses idle (fase D1). Admission membatalkan hitungan; giliran yang selesai menghitung
  // ulang. Gate tidak diperlukan: penutupan hanya terjadi saat tenang, dan `ensureSession`
  // menunggu `closing` sebelum spawn baru.
  const idleReaper = createIdleReaper({
    timeoutMs: seams.idleProcessTimeoutMs ?? OPENCODE_IDLE_PROCESS_TIMEOUT_MS,
    serialize: (task) => task(),
    isQuiet: () => !(session?.busy ?? false) && queue.pendingCount() === 0,
    waitQuiesced: () => session?.idle ?? Promise.resolve(),
    close: async () => {
      const current = session;
      if (!current) return;
      deps.logger.info("opencode process idle; closing to free memory", {
        module: LOG_MODULE,
        sessionId: deps.sessionId,
      });
      session = null;
      closing = current.close().catch((error: unknown) =>
        deps.logger.warn("opencode idle close failed", {
          module: LOG_MODULE,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      await closing;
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
    runtimeCatchUp: () =>
      buildOpencodeRuntimeCatchUp(deps.sessionStore, deps.sessionId, runtimeSeenUntil),
    close: async () => {
      idleReaper.clear();
      releaseModeSync();
      await session?.close();
      session = null;
    },
  };
}
