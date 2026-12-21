/**
 * Per-session owner of one ACP engine process (docs/fungu/mesin-luar-agnostik.md). `input-facade`
 * calls `admit` for prompts whose model selection carries the descriptor's `providerId`;
 * everything else keeps the ZCode runtime path. Perbedaan antar engine hanya lewat descriptor —
 * tidak ada nama mesin atau cabang provider di modul ini.
 *
 * Admission: idle -> start; busy -> queue (default), send-now (preempt) or guide. ACP cannot
 * insert input into a running turn, so `guide` is held like `queue`. The generic
 * `createExternalPromptQueue` owns the `TurnSteer*` event order.
 *
 * Resume and cross-engine catch-up: the stored engine id is loaded with `session/load`; turns
 * another engine answered since this engine's last turn are prepended via `contextPrefix`, and
 * `runtimeCatchUp()` returns engine turns the ZCode runtime has not seen. The idle reaper closes
 * a quiet process after the descriptor's timeout; the title-once flag lives here (not in the
 * process) so it survives an idle reap.
 */
import {
  createExternalPromptQueue,
  createIdleReaper,
  externalAttachmentMetas,
  saveExternalUserMessage,
  type ExternalEngineController,
  type ExternalEngineControllerDeps,
  type ExternalEngineSelection,
} from "../external-engine/index.js";
import { buildAcpCatchUp, buildAcpRuntimeCatchUp } from "./acpCatchUp.js";
import { AcpEngineSession } from "./acpSession.js";
import type { AcpEngineDescriptor, AcpStartProcess } from "./descriptor.js";

/** Test seams; the engine passes none, so production always starts the engine's real process. */
export interface AcpControllerSeams {
  start?: AcpStartProcess;
  /** Override batas idle proses (test); default `descriptor.idleProcessTimeoutMs`. */
  idleProcessTimeoutMs?: number;
}

/** Frozen at admission time: the selection and the session mode the held turn will run with. */
interface AcpQueuePayload {
  selection: ExternalEngineSelection;
  mode: string | undefined;
}

export function createAcpController(
  descriptor: AcpEngineDescriptor,
  deps: ExternalEngineControllerDeps,
  seams: AcpControllerSeams = {},
): ExternalEngineController {
  const label = descriptor.agentLabel;
  let session: AcpEngineSession | null = null;
  // Penutupan proses idle yang sedang berjalan; spawn baru menunggu dulu agar dua proses tidak
  // memakai id sesi yang sama bersamaan.
  let closing: Promise<void> = Promise.resolve();
  // Judul dari engine diteruskan sekali per sesi Fungu. Flag hidup di controller (bukan di
  // proses), supaya tetap berlaku setelah penutup idle membuat proses baru.
  let sessionTitleForwarded = false;
  const onSessionTitle = (title: string): void => {
    if (sessionTitleForwarded || !deps.persistGeneratedTitle) return;
    sessionTitleForwarded = true;
    void deps.persistGeneratedTitle(title).catch((error: unknown) =>
      deps.logger.warn(`${label} session title persistence failed`, {
        module: descriptor.logModule,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  };
  // Turns older than this moment were hydrated into the ZCode runtime on cold resume.
  const runtimeSeenUntil = Date.now();

  const ensureSession = async (): Promise<AcpEngineSession> => {
    await closing;
    if (session) return session;
    const storedEngineSessionId = await descriptor.readStoredEngineSessionId(
      deps.sessionStore,
      deps.sessionId,
    );
    session = new AcpEngineSession(descriptor, {
      sessionId: deps.sessionId,
      workingDirectory: deps.workingDirectory,
      resumeSessionId: storedEngineSessionId,
      ...(deps.env ? { env: deps.env } : {}),
      ...(deps.autoCompactTokens ? { autoCompactTokens: deps.autoCompactTokens } : {}),
      ...(seams.start ? { start: seams.start } : {}),
      traceContext: deps.traceContext,
      appendEvent: deps.appendEvent,
      readProjection: deps.readProjection,
      sessionStore: deps.sessionStore,
      // Panel kanan subagent mesin luar; host tanpa dukungan sesi anak melewatinya kosong.
      openChildSession: deps.openChildSession,
      logger: deps.logger,
      onSessionTitle,
      onEngineSessionId: (engineSessionId) => {
        // Disimpan segera setelah `session/new` supaya proses baru bisa `session/load`.
        void descriptor
          .writeStoredEngineSessionId(deps.sessionStore, deps.sessionId, engineSessionId)
          .catch((error: unknown) =>
            deps.logger.warn(`${label} session id persistence failed`, {
              module: descriptor.logModule,
              error: error instanceof Error ? error.message : String(error),
            }),
          );
      },
    });
    return session;
  };

  const queue = createExternalPromptQueue<AcpQueuePayload>({
    sessionId: deps.sessionId,
    traceContext: deps.traceContext,
    appendEvent: deps.appendEvent,
    logger: deps.logger,
    logModule: descriptor.logModule,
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
        // Fungu: Plan adalah flag overlay submission (`intent.planEnabled`), bukan nilai
        // `switchCollaborationMode` — UI return early untuk plan (SessionPane handleSwitchMode)
        // supaya mode berlaku lewat submission berikutnya, jadi mesin ACP wajib membaca flag itu
        // dari intent di sini. Tanpa ini mode engine tetap mode dasar saat session Plan aktif dan
        // alur plan milik engine (mis. `exit_plan_mode` Qwen) tidak pernah terpicu.
        // `undefined` = mode absent: keep the live policy, never silently downgrade or upgrade.
        if (options?.intent?.planEnabled === true) {
          current.setPolicy(descriptor.policyFromSessionMode("plan"));
        } else if (payload.mode !== undefined) {
          current.setPolicy(descriptor.policyFromSessionMode(payload.mode));
        }
        // Giliran yang dijawab mesin lain sejak giliran engine ini terakhir; saat `session/load`
        // gagal, seluruh riwayat Fungu dikirim karena engine kehilangan konteksnya.
        const contextPrefix = await buildAcpCatchUp(
          deps.sessionStore,
          deps.sessionId,
          descriptor.agentName,
          current.resumeFailed,
        );
        const receipt = current.admitPrompt(input, {
          ...options,
          ...(contextPrefix ? { contextPrefix } : {}),
          model: payload.selection.modelId,
          // Q15: effort milik selection (pola controller claude-cli yang membaca
          // `selection.options.reasoningLevel`), bukan field effort opsi pemanggil.
          ...(payload.selection.options?.reasoningLevel
            ? { effort: payload.selection.options.reasoningLevel }
            : {}),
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
          agentName: descriptor.agentName,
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

  // Penutup proses idle. Admission membatalkan hitungan; giliran yang selesai menghitung ulang.
  // Gate tidak diperlukan: penutupan hanya terjadi saat tenang, dan `ensureSession` menunggu
  // `closing` sebelum spawn baru.
  const idleReaper = createIdleReaper({
    timeoutMs: seams.idleProcessTimeoutMs ?? descriptor.idleProcessTimeoutMs,
    serialize: (task) => task(),
    isQuiet: () => !(session?.busy ?? false) && queue.pendingCount() === 0,
    waitQuiesced: () => session?.idle ?? Promise.resolve(),
    close: async () => {
      const current = session;
      if (!current) return;
      deps.logger.info(`${label} process idle; closing to free memory`, {
        module: descriptor.logModule,
        sessionId: deps.sessionId,
      });
      session = null;
      closing = current.close().catch((error: unknown) =>
        deps.logger.warn(`${label} idle close failed`, {
          module: descriptor.logModule,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      await closing;
    },
  });

  // `switchCollaborationMode`: the policy applies to the next permission request at once (no
  // respawn); held items run with the newest mode.
  const releaseModeSync = descriptor.registerModeSync(deps.sessionId, (mode) => {
    session?.setPolicy(descriptor.policyFromSessionMode(mode));
    queue.updatePayloads((payload) => ({ ...payload, mode }));
  });

  return {
    handles: (selection): selection is ExternalEngineSelection =>
      selection?.providerId === descriptor.providerId,
    admit: (input, selection, mode, options) =>
      queue.admit(input, { selection, mode }, options),
    ownsPendingInput: (pendingInputId) => queue.owns(pendingInputId),
    discardPendingInput: (pendingInputId, reason) => queue.discard(pendingInputId, reason),
    runtimeCatchUp: () =>
      buildAcpRuntimeCatchUp(
        deps.sessionStore,
        deps.sessionId,
        descriptor.agentName,
        runtimeSeenUntil,
      ),
    close: async () => {
      idleReaper.clear();
      releaseModeSync();
      await session?.close();
      session = null;
    },
  };
}
