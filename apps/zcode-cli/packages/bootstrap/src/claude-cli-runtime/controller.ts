/**
 * Per-session owner of the Claude chat process. `input-facade` calls `admit` for prompts whose
 * model selection uses provider `claude-cli`; everything else keeps the ZCode runtime path.
 *
 * Admission (docs/claude-subscription.md §7): idle → start; busy → queue (default), steer
 * (guide, no attachments) or preempt (startNow). Queue items are held here, announced with
 * `TurnSteerQueued`, and drained FIFO at the next turn boundary. Drain awaits
 * `session.quiesced`, so a CLI auto-started steer turn can never race the drained stdin write.
 */
import {
  CLAUDE_CLI_PROVIDER_ID,
  claudePermissionModeFromSessionMode,
  sameClaudePermissionMode,
  shouldRespawnForClaudePermissionMode,
} from "@zcode/shared/claude-cli";
import {
  SessionEventType,
  createMessageId,
  createSessionEvent,
  createTurnId,
  type Logger,
  type SessionEvent,
  type SessionId,
  type SessionProjection,
  type SessionStorePort,
  type SessionTitleSource,
  type TraceContext,
  type TurnId,
  type TurnInputIntentMetadata,
} from "@zcode/contracts";
import { readableTitleText } from "@zcode/shared/session-title-text";
import type { PromptAdmissionReceipt } from "@zcode/core";
import { ClaudeChatSession } from "./claudeChatSession.js";
import { unauthenticatedClaudeAiConnectors } from "./claudeMcpConnectors.js";
import type { ClaudeAdmitOptions, ClaudeModelSelection } from "./contract.js";
import {
  createIdleReaper,
  type ExternalEngineController,
  type ExternalEngineControllerDeps,
} from "../external-engine/index.js";
import { buildCatchUp } from "./contextCatchUp.js";
import { registerClaudePermissionModeSync } from "./interactionBridge.js";
import { claudeAttachmentMetas, saveClaudeUserMessage } from "./transcriptPersistence.js";
import { readStoredClaudeSession, writeStoredClaudeSession } from "./sessionResume.js";

/** Match Core's queue payload preview/size so the projection renders identical rows. */
const PREVIEW_CHARS = 200;

/**
 * Judul hanya dibuat untuk sesi yang judulnya masih bawaan; `custom` (user menimpa) dan
 * `generated` (sudah pernah dibuat) tidak disentuh — sama dengan sidecar core.
 */
const GENERATED_TITLE_EXPECTED_SOURCES: readonly SessionTitleSource[] = ["default", "first_input"];

/** Input lebih pendek sudah terbaca sebagai judul; jangan bakar satu panggilan model. */
const MIN_TITLE_INPUT_CHARS = 10;

/**
 * Proses `claude` yang menganggur selama ini ditutup untuk membebaskan memori
 * (docs/fungu/claude-subscription.md §"Proses idle"). Pesan berikutnya spawn ulang + `--resume`.
 */
export const CLAUDE_IDLE_PROCESS_TIMEOUT_MS = 10 * 60_000;

function previewInput(value: string): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= PREVIEW_CHARS) return normalized;
  return `${normalized.slice(0, PREVIEW_CHARS)}...`;
}

function measureUtf8Bytes(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

type Delivery = "startNow" | "queue" | "guide";

/** Map the v4 requested delivery to the Claude admission route (attachments → queue). */
function resolveDelivery(
  intent: TurnInputIntentMetadata | undefined,
  hasAttachments: boolean,
): Delivery {
  const requested = intent?.requestedDelivery ?? "startNow";
  if (requested === "guide" && hasAttachments) {
    // guide + attachments: same fallback as Core (guide.attachmentsUnsupported) → queue.
    return "queue";
  }
  return requested === "auto" ? "startNow" : requested;
}

/** One held queue item, frozen at admission time (model, attachments, intent). */
interface HeldItem {
  pendingInputId: string;
  input: string;
  selection: ClaudeModelSelection;
  mode: string | undefined;
  options: ClaudeAdmitOptions;
}

/** Claude's per-session controller is the generic external-engine controller. */
export type ClaudeChatController = ExternalEngineController;

export function createClaudeChatController(deps: {
  sessionId: SessionId;
  workingDirectory: string;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  readProjection: () => Promise<SessionProjection>;
  sessionStore?: SessionStorePort;
  /** Port sesi anak subagent (docs/fungu/subagent-panel-claude.md); diteruskan ke sesi. */
  openChildSession?: ExternalEngineControllerDeps["openChildSession"];
  logger: Logger;
  /**
   * Judul sesi dari mesin (docs/fungu/session-title-ai.md). Absent = tidak pernah mencoba
   * (host tanpa konfigurasi judul, mis. automation). Judul diminta ke proses chat yang hidup
   * lewat control request `generate_session_title`, jadi teksnya sama dengan judul sesi Claude
   * CLI; penulisan tetap lewat core (CAS titleSource).
   */
  persistGeneratedTitle?: ExternalEngineControllerDeps["persistGeneratedTitle"];
  /** Batas auto-compact pilihan user (docs/fungu/batas-auto-compact.md). */
  autoCompactTokens?: () => number | undefined;
  /** Override batas idle proses (test); default {@link CLAUDE_IDLE_PROCESS_TIMEOUT_MS}. */
  idleProcessTimeoutMs?: number;
}): ClaudeChatController {
  let session: ClaudeChatSession | null = null;
  const pending: HeldItem[] = [];
  // Claude 消息早于此刻的部分已在 cold resume 时 hydrate 进 runtime，不需要再补给它。
  const runtimeSeenUntil = Date.now();
  /** Judul dicoba sekali per sesi per proses; retry hanya terjadi setelah aplikasi dibuka ulang. */
  let titleAttempted = false;

  /**
   * Serializes admission decisions and drain steps. Drain steps may await `quiesced` (which
   * resolves from CLI stream events, independent of this gate), so no deadlock is possible.
   */
  let gate: Promise<void> = Promise.resolve();
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const run = gate.then(task, task);
    gate = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const emitEvent = (
    type: SessionEventType,
    payload: unknown,
    turnId: TurnId | undefined,
  ): void => {
    const event = createSessionEvent(type, deps.sessionId, payload, {
      ...(turnId ? { turnId } : {}),
      traceId: deps.traceContext.traceId,
    });
    void deps
      .appendEvent(event, deps.traceContext)
      .catch((error: unknown) =>
        deps.logger.warn("Claude queue event append failed", {
          module: "bootstrap.claude_cli_runtime",
          error: error instanceof Error ? error.message : String(error),
          sessionEventType: type,
        }),
      );
  };

  const ensureSession = async (
    selection: ClaudeModelSelection,
    mode: string | undefined,
    deferMode = false,
  ): Promise<ClaudeChatSession> => {
    // `null` = mode absent/unknown: a new process uses the CLI default (Manual), a live one
    // keeps whatever it runs with — never silently downgrade a bypass session.
    const claudeMode = claudePermissionModeFromSessionMode(mode);
    // Fungu: env batas auto-compact hanya dibaca saat spawn. Ganti proses (--resume) bila nilainya
    // berubah, kecuali ada kerja yang akan ikut mati (docs/fungu/batas-auto-compact.md).
    const autoCompactTokens = deps.autoCompactTokens?.() || undefined;
    let keptMode: typeof claudeMode = null;
    if (
      !deferMode &&
      session?.alive &&
      session.autoCompactTokens !== autoCompactTokens &&
      !session.busy &&
      !session.holdsBackgroundWork &&
      session.pendingSteerCount === 0
    ) {
      keptMode = session.desiredPermissionMode as typeof claudeMode;
      await session.close();
      session = null;
    }
    if (session?.alive) {
      // deferMode: a mid-turn admission (hold/steer) must never sync or respawn — that would
      // kill a running turn; the mode is applied when the next turn actually starts.
      if (deferMode) return session;
      // `null` = mode absent/unknown: keep whatever the live process runs with.
      if (claudeMode === null) return session;
      // Niat sesi selalu mengikuti mode submission terbaru (termasuk hasil card
      // "Allow and switch to …"). Bila target masih bypass dan proses belum, langkah di bawah
      // tetap spawn ulang supaya fakta proses menyusul.
      session.setDesiredPermissionMode(claudeMode);
      if (sameClaudePermissionMode(session.claudePermissionMode, claudeMode)) return session;
      // Bug 根因：mode 只在 spawn 时生效，会话中途换 mode（如 Full access）对长活进程无效。
      // 修复：set_permission_mode 同步；进入 bypassPermissions 被 CLI 拒绝（bypass_not_launched），
      // 同步失败（旧版 CLI 不支持）也一样兜底——杀进程按目标 mode 重新 spawn（--resume 保上下文）。
      const switched = shouldRespawnForClaudePermissionMode(session.claudePermissionMode, claudeMode)
        ? false
        : await session.syncPermissionMode(claudeMode);
      if (switched) return session;
      await session.close();
      session = null;
    }
    const stored = await readStoredClaudeSession(deps.sessionStore, deps.sessionId);
    const effort = selection.options?.reasoningLevel ?? null;
    // Konektor claude.ai needs-auth menutupi MCP plugin/user ber-URL sama di `-p`; blokir.
    const deniedMcpServers = await unauthenticatedClaudeAiConnectors({
      workingDirectory: deps.workingDirectory,
    });
    session = new ClaudeChatSession({
      sessionId: deps.sessionId,
      workingDirectory: deps.workingDirectory,
      model: selection.modelId,
      effort,
      permissionMode: claudeMode ?? keptMode,
      deniedMcpServers,
      ...(autoCompactTokens ? { autoCompactTokens } : {}),
      resumeSessionId: stored?.claudeSessionId ?? null,
      traceContext: deps.traceContext,
      appendEvent: deps.appendEvent,
      readProjection: deps.readProjection,
      sessionStore: deps.sessionStore,
      openChildSession: deps.openChildSession,
      logger: deps.logger,
      onClaudeSessionId: (claudeSessionId) => {
        void writeStoredClaudeSession(deps.sessionStore, deps.sessionId, {
          claudeSessionId,
          model: selection.modelId,
          effort,
        }).catch((error: unknown) =>
          deps.logger.warn("Claude session id persistence failed", {
            module: "bootstrap.claude_cli_runtime",
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      },
    });
    return session;
  };

  // 内存问题根因：每个 Claude 会话常驻一个 `claude` 进程，只有关闭会话/退出应用才回收，
  // 会话越多占用越大。修复：giliran selesai lalu menganggur sekian lama → proses ditutup;
  // admission berikutnya lewat ensureSession spawn ulang dengan `--resume`, konteks tetap.
  // Timer dan aturan tenang ada di helper bersama (external-engine/idleReaper.ts, fase D1).
  const idleProcessTimeoutMs = deps.idleProcessTimeoutMs ?? CLAUDE_IDLE_PROCESS_TIMEOUT_MS;
  const idleReaper = createIdleReaper({
    timeoutMs: idleProcessTimeoutMs,
    serialize,
    // Tanpa proses hidup tidak ada yang perlu ditunggu atau ditutup (sama seperti sebelumnya).
    isQuiet: () => {
      const current = session;
      if (!current?.alive) return true;
      // 后台任务（background Bash / 后台子代理）在回合结束后仍在运行；原先只看回合与队列，
      // 空闲回收会杀掉进程连带后台任务。修复：后台任务未结束视为不空闲
      // （docs/fungu/claude-subscription.md, "Pekerjaan background menahan penutupan"）。
      if (current.holdsBackgroundWork) return false;
      return !(current.busy || current.pendingSteerCount > 0 || pending.length > 0);
    },
    // Giliran (mis. steer yang dimulai CLI sendiri) masih jalan: hitung ulang setelah tenang.
    waitQuiesced: () => session?.quiesced ?? Promise.resolve(),
    close: async () => {
      const current = session;
      if (!current?.alive) return;
      deps.logger.info("Claude process idle; closing to free memory", {
        module: "bootstrap.claude_cli_runtime",
        sessionId: deps.sessionId,
        idleProcessTimeoutMs,
      });
      session = null;
      await current.close();
    },
  });

  /** Every turn the controller starts drains the queue again after it completes. */
  const chainDrain = (receipt: PromptAdmissionReceipt): void => {
    if (receipt.kind !== "started") return;
    const afterTurn = (): void => {
      idleReaper.arm();
      void serialize(() => drainStep());
    };
    void receipt.completion.then(afterTurn, afterTurn);
  };

  /**
   * Judul sesi dari Claude CLI untuk pesan pertama (docs/fungu/session-title-ai.md). Dipicu
   * saat giliran dimulai, bukan setelah selesai, supaya judul berganti selagi jawaban masih
   * mengalir. Judul diminta ke proses chat yang hidup (`generate_session_title`), jadi teksnya
   * sama dengan judul sesi yang ditampilkan Claude CLI. Penjaga disinkronkan di depan: satu
   * percobaan per sesi, input pendek tidak dihitung, dan sesi yang judulnya sudah
   * `custom`/`generated` dilewati (store memeriksa ulang saat menulis, jadi rename di tengah
   * permintaan tetap menang).
   */
  const maybeGenerateSessionTitle = (
    item: { input: string; options: ClaudeAdmitOptions },
    current: ClaudeChatSession,
  ): void => {
    const persist = deps.persistGeneratedTitle;
    if (!persist || titleAttempted) return;
    // Instruksi lanjutan kuota bukan tulisan user; jangan jadi bahan judul.
    if (item.options.intent?.source?.kind === "quotaResume") return;
    const seed = readableTitleText(item.options.displayInput ?? item.input)
      .trim()
      .replace(/\s+/g, " ");
    if (Array.from(seed).length < MIN_TITLE_INPUT_CHARS) return;
    titleAttempted = true;
    void (async () => {
      const store = deps.sessionStore;
      if (!store) return;
      const stored = await store.getSession(deps.sessionId);
      if (!stored || stored.parentID) return;
      if (!GENERATED_TITLE_EXPECTED_SOURCES.includes(stored.titleSource ?? "first_input")) return;
      const title = await current.generateSessionTitle(seed);
      if (!title) return;
      await persist(title);
    })().catch((error: unknown) =>
      deps.logger.warn("Claude session title generation failed", {
        module: "bootstrap.claude_cli_runtime",
        sessionId: deps.sessionId,
        errorMessage: error instanceof Error ? error.message : String(error),
      }),
    );
  };

  const startTurn = async (
    item: { input: string; selection: ClaudeModelSelection; mode: string | undefined; options: ClaudeAdmitOptions },
    ensured?: ClaudeChatSession,
  ): Promise<PromptAdmissionReceipt> => {
    const current = ensured ?? (await ensureSession(item.selection, item.mode));
    const contextPrefix = await buildCatchUp(deps.sessionStore, deps.sessionId, "claude");
    const receipt = current.admitPrompt(item.input, {
      ...item.options,
      ...(contextPrefix ? { contextPrefix } : {}),
      model: item.selection.modelId,
      ...(item.selection.options?.reasoningLevel ? { effort: item.selection.options.reasoningLevel } : {}),
    });
    chainDrain(receipt);
    if (receipt.kind === "started") maybeGenerateSessionTitle(item, current);
    return receipt;
  };

  /**
   * Non-blocking drain step: it runs inside the gate but never awaits a running turn or
   * unread steer delivery (that would block other admissions' ACK for minutes). Instead it
   * re-arms itself on the next turn end / quiesce and returns immediately. Busy checks read
   * the live process before any mode transition (a respawn must not kill a running turn).
   */
  const drainStep = async (): Promise<void> => {
    if (pending.length === 0) return;
    const item = pending[0];
    const existing = session;
    if (existing?.busy) {
      void existing.idle.then(
        () => scheduleDrain(),
        () => scheduleDrain(),
      );
      return;
    }
    if (existing && existing.pendingSteerCount > 0) {
      // The CLI auto-starts a turn for the unread steer; wait it out via quiesce.
      void existing.quiesced.then(
        () => scheduleDrain(),
        () => scheduleDrain(),
      );
      return;
    }
    const current = await ensureSession(item.selection, item.mode);
    if (current.busy || current.pendingSteerCount > 0) {
      void current.quiesced.then(
        () => scheduleDrain(),
        () => scheduleDrain(),
      );
      return;
    }
    const next = pending.shift();
    if (!next) return;

    const messageId = createMessageId();
    // turnId ditetapkan sekarang agar baris yang disimpan sebelum giliran mulai membawa
    // anchor.turnId yang sama dengan TurnStarted-nya (lihat externalMessageAnchor).
    const drainedTurnId = createTurnId();
    // Durable row first: TurnSteerDrained releases the live-input pin, which must not outrun
    // the persisted transcript (same invariant as Core's session-input promotion).
    if (deps.sessionStore) {
      await saveClaudeUserMessage(deps.sessionStore, {
        sessionId: deps.sessionId,
        messageId,
        createdAt: Date.now(),
        text: next.input,
        attachments: claudeAttachmentMetas(next.options.attachments ?? []),
        turnId: drainedTurnId,
        ...(next.options.inputId ? { sourceCommandId: next.options.inputId } : {}),
        ...(next.options.intent ? { intent: next.options.intent } : {}),
      }).catch((error: unknown) =>
        deps.logger.warn("Claude queued message persistence failed", {
          module: "bootstrap.claude_cli_runtime",
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    }
    const boundaryTurnId = current.lastTurnId ?? current.activeTurnId;
    emitEvent(
      SessionEventType.TurnSteerDrained,
      {
        pendingInputIds: [next.pendingInputId],
        ...(next.options.queryId ? { queryIds: [next.options.queryId] } : {}),
        targetTurnId: boundaryTurnId,
        injectedMessageIds: [messageId],
        drainedInputs: [
          {
            pendingInputId: next.pendingInputId,
            messageId,
            text: next.options.displayInput ?? next.input,
            delivery: "queue",
            ...(next.options.intent ? { intent: next.options.intent } : {}),
          },
        ],
      },
      boundaryTurnId,
    );
    const receipt = await startTurn(
      {
        input: next.input,
        selection: next.selection,
        mode: next.mode,
        options: { ...next.options, userMessageId: messageId, turnId: drainedTurnId },
      },
      current,
    );
  };

  const scheduleDrain = (): void => {
    void serialize(() => drainStep()).catch((error: unknown) =>
      deps.logger.warn("Claude queue drain failed", {
        module: "bootstrap.claude_cli_runtime",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  };

  /**
   * `switchCollaborationMode` dari UI/ekstensi: terapkan mode permission ke sesi hidup
   * (docs/fungu/claude-subscription.md §4). Giliran yang sedang berjalan tidak pernah di-respawn;
   * masuk `bypassPermissions` menunggu giliran berikutnya, celahnya ditutup auto-allow.
   * Item antrean yang belum jalan ikut mode terbaru.
   */
  const applySessionMode = (mode: string): void => {
    void serialize(async () => {
      const target = claudePermissionModeFromSessionMode(mode);
      if (target === null) return;
      for (const item of pending) item.mode = mode;
      const current = session;
      if (!current?.alive) return;
      current.setDesiredPermissionMode(target);
      if (sameClaudePermissionMode(current.claudePermissionMode, target)) return;
      const busy = current.busy || current.pendingSteerCount > 0;
      if (shouldRespawnForClaudePermissionMode(current.claudePermissionMode, target)) {
        // bypass hanya sah saat spawn; giliran hidup tidak boleh dibunuh.
        if (!busy) {
          await current.close();
          session = null;
        }
        return;
      }
      const switched = await current.syncPermissionMode(target);
      // Gagal sinkron (CLI lama / busy): niat target tetap tersimpan dan dicoba lagi saat
      // admission berikutnya; saat idle proses dibereskan agar spawn ulang memakai target.
      if (!switched && !busy) {
        await current.close();
        session = null;
      }
    });
  };
  const releaseModeSync = registerClaudePermissionModeSync(deps.sessionId, applySessionMode);

  return {
    handles: (selection): selection is ClaudeModelSelection =>
      selection?.providerId === CLAUDE_CLI_PROVIDER_ID,
    admit: (input, selection, mode, options) =>
      serialize(async () => {
        const delivery = resolveDelivery(
          options.intent,
          (options.attachments?.length ?? 0) > 0,
        );
        // "Busy" is read off the live process BEFORE any mode transition: a respawn
        // (close()) may only happen while idle so it can never interrupt a turn in flight.
        const existing = session;
        const busy =
          (existing?.busy ?? false) ||
          (existing ? existing.pendingSteerCount > 0 : false) ||
          pending.length > 0;

        if (!busy) {
          const current = await ensureSession(selection, mode);
          return await startTurn({ input, selection, mode, options }, current);
        }
        if (delivery === "startNow" && existing?.busy && existing.pendingSteerCount === 0) {
          // Send-now preempts the running turn (same as the stop button), then starts.
          // With unread steers the CLI would run them first, so hold as a queue item instead.
          existing.stopTurn();
          await existing.idle;
          const current = await ensureSession(selection, mode);
          return await startTurn({ input, selection, mode, options }, current);
        }
        if (delivery === "guide" && existing?.busy) {
          const contextPrefix = await buildCatchUp(deps.sessionStore, deps.sessionId, "claude");
          existing.steerPrompt(input, {
            ...options,
            ...(contextPrefix ? { contextPrefix } : {}),
            model: selection.modelId,
            ...(selection.options?.reasoningLevel
              ? { effort: selection.options.reasoningLevel }
              : {}),
            intent: options.intent ? { ...options.intent, admittedDelivery: "guide" } : undefined,
          });
          return {
            kind: "queued",
            pendingInputId: options.intent?.queueItemId ?? options.inputId ?? createMessageId(),
            queueLength: pending.length,
            turnId: existing.activeTurnId as TurnId,
          };
        }
        return await holdForQueue(input, selection, mode, options);
      }),

    ownsPendingInput: (pendingInputId) =>
      pending.some((item) => item.pendingInputId === pendingInputId),

    discardPendingInput: (pendingInputId, reason) =>
      serialize(async () => {
        const index = pending.findIndex((item) => item.pendingInputId === pendingInputId);
        if (index < 0) return false;
        const [item] = pending.splice(index, 1);
        const boundaryTurnId = session?.lastTurnId ?? session?.activeTurnId ?? createTurnId();
        emitEvent(
          SessionEventType.TurnSteerDiscarded,
          {
            pendingInputIds: [item.pendingInputId],
            targetTurnId: boundaryTurnId,
            reason: reason === "promoted" ? "promoted" : "user_removed",
          },
          boundaryTurnId,
        );
        return true;
      }),

    runtimeCatchUp: () => buildCatchUp(deps.sessionStore, deps.sessionId, "runtime", runtimeSeenUntil),
    close: async () => {
      idleReaper.clear();
      releaseModeSync();
      await session?.close();
      session = null;
    },
  };

  async function holdForQueue(
    input: string,
    selection: ClaudeModelSelection,
    mode: string | undefined,
    options: ClaudeAdmitOptions,
  ): Promise<PromptAdmissionReceipt> {
    // Holding never transitions the permission mode: the live process keeps running; the
    // held item's mode is applied when it drains into a turn.
    const current = await ensureSession(selection, mode, true);
    const pendingInputId = options.intent?.queueItemId ?? options.inputId ?? createMessageId();
    const intent: TurnInputIntentMetadata | undefined = options.intent
      ? { ...options.intent, admittedDelivery: "queue" }
      : undefined;
    const turnId = current.activeTurnId ?? current.lastTurnId ?? createTurnId();
    emitEvent(
      SessionEventType.TurnSteerQueued,
      {
        pendingInputId,
        ...(options.inputId ? { inputId: options.inputId } : {}),
        ...(options.queryId ? { queryId: options.queryId } : {}),
        input,
        inputPreview: previewInput(options.displayInput ?? input),
        inputSize: measureUtf8Bytes(input),
        ...(intent ? { intent } : {}),
        targetTurnId: turnId,
        queueLength: pending.length + 1,
      },
      turnId,
    );
    pending.push({
      pendingInputId,
      input,
      selection,
      mode,
      options,
    });
    scheduleDrain();
    return {
      kind: "queued",
      pendingInputId,
      queueLength: pending.length,
      turnId,
    };
  }
}
