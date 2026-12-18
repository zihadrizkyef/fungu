/**
 * Generic ACP chat session (docs/fungu/mesin-luar-agnostik.md): one long-lived agent process per
 * Fungu session, started lazily on the first prompt. Every engine difference (process start,
 * `initialize` params, model selection, config parsing, error classification, permission policy,
 * subagent channel) arrives through the `AcpEngineDescriptor` — no engine name and no provider
 * branch appear in this module.
 *
 * Scope: spawn, `initialize`, `session/new`, per-turn model + agent-mode application, prompt,
 * text/reasoning streaming, tool mapping (`ToolCall*`), permission dialogs by session mode,
 * `ModelComplete`/`TurnComplete`, and the engine's stable `TurnError` codes. It never reads the
 * agent's auth files and never installs anything. Every observable fact goes through
 * `appendEvent`, in stream order, so the v4 projection and session store are reused.
 *
 * The held-prompt queue, send-now and discard live in the controller (acpController.ts); this
 * class runs one turn at a time and rejects a second `admitPrompt` while busy.
 *
 * Resume: a new process loads the stored engine session (`session/load`) and drops the replayed
 * history, because Fungu already has the transcript. The replay arrives as `session/update`
 * notifications BEFORE the load result, so nothing is emitted while the `replaying` flag is
 * set. When the load fails with an error the descriptor classifies as session-lost, the session
 * is recreated and `resumeFailed` tells the controller to send the whole history as catch-up.
 */
import { resolve as resolvePath } from "node:path";
import { ACP_METHOD_NOT_FOUND, AcpRpcError, acpPromptBlocks } from "@zcode/shared/acp";
import {
  SessionEventType,
  createMessageId,
  createQueryId,
  createSessionEvent,
  createTurnId,
  type Logger,
  type SessionEvent,
  type SessionId,
  type SessionProjection,
  type SessionStorePort,
  type TraceContext,
  type TurnId,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt, TurnResult } from "@zcode/core";
import {
  externalAttachmentMetas,
  saveExternalAssistantMessage,
  saveExternalToolPart,
  saveExternalUserMessage,
  writeEngineModelSelection,
  type ExternalEngineAdmitOptions,
  type ExternalEngineControllerDeps,
} from "../external-engine/index.js";
import { handleAcpPermissionRequest, type AcpPermissionPort } from "./acpPermission.js";
import {
  closeAcpSegments,
  handleAcpUpdate,
  handleSessionInfoUpdate,
  type AcpStreamPort,
} from "./acpStream.js";
import type { AcpActiveTurn, AcpToolRecord } from "./acpTurn.js";
import {
  AcpTurnError,
  EMPTY_ACP_CONFIG,
  type AcpConfigSnapshot,
  type AcpEngineDescriptor,
  type AcpErrorPayload,
  type AcpPolicy,
  type AcpProcessHandle,
  type AcpStartProcess,
  type AcpSubagentHooks,
  type AcpSubagentPort,
  type AcpSubscriptionQuota,
} from "./descriptor.js";

/** How long to wait for the prompt to end after `session/cancel` before killing the process. */
const STOP_GRACE_MS = 5_000;
const BOOT_TIMEOUT_MS = 60_000;

export interface AcpSessionOptions {
  sessionId: SessionId;
  workingDirectory: string;
  /** Engine session id from a previous process (`session/load`). */
  resumeSessionId?: string | null;
  env?: NodeJS.ProcessEnv;
  /** Explicit binary (tests, override); default = the engine's own resolver. */
  command?: string;
  /** Test seam: replaces the engine's real process start. */
  start?: AcpStartProcess;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  /** Projection returned in `TurnResult` after the turn's events are appended. */
  readProjection: () => Promise<SessionProjection>;
  sessionStore?: SessionStorePort;
  /**
   * Diteruskan dari ExternalEngineControllerDeps; bila ada dan descriptor punya hook subagent,
   * subagent mendapat sesi anak (panel kanan subagent mesin luar).
   */
  openChildSession?: ExternalEngineControllerDeps["openChildSession"];
  logger?: Logger;
  /** Called when a new engine session id exists, so it can be stored for `session/load`. */
  onEngineSessionId?: (engineSessionId: string) => void;
  /** Judul pertama dari `session_info_update`; controller membatasi jadi sekali per sesi. */
  onSessionTitle?: (title: string) => void;
}

export interface AcpAdmitOptions extends ExternalEngineAdmitOptions {
  /** Model id from the composer; empty = keep the engine's active model, else its first model. */
  model?: string;
}

interface TurnOutcome {
  stopReason: string;
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens: number };
  error?: AcpErrorPayload;
  /** Sinyal kuota reaktif dari galat giliran (Q16); disimpan sesi dan dipancar di ModelComplete. */
  quota?: AcpSubscriptionQuota;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export class AcpEngineSession {
  private readonly cwd: string;
  private proc: AcpProcessHandle | null = null;
  private ready: Promise<void> | null = null;
  private acpSessionId: string | null;
  /** Config state dari hasil sesi/respons terakhir: daftar model, model aktif, mode aktif. */
  private configState: AcpConfigSnapshot = EMPTY_ACP_CONFIG;
  private policyState: AcpPolicy;
  /**
   * Snapshot kuota reaktif terakhir (Q16). Sekali engine melaporkan kredit habis, setiap
   * ModelComplete berikutnya membawanya lagi karena patch `usage` v4 mengganti kunci utuh
   * tanpa deep merge (pola `latestQuota` claude-cli, docs/fungu/kuota-claude.md).
   */
  private latestQuota: AcpSubscriptionQuota | null = null;
  /** Set when `session/load` failed: the engine lost the history, so catch-up must send it all. */
  private resumeFailedFlag = false;
  /** While `session/load` replays history its updates are dropped: Fungu already has them. */
  private replaying = false;
  private turn: AcpActiveTurn | null = null;
  private lastTurn: AcpActiveTurn | null = null;
  private turnDone: Promise<void> = Promise.resolve();
  private turnNumber = 0;
  private stopRequested = false;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private eventQueue: Promise<void> = Promise.resolve();
  /** Tool calls of the running turn (toolCallId -> record), cleared when the turn ends. */
  private readonly tools = new Map<string, AcpToolRecord>();
  private readonly pendingInteractions = new Set<() => void>();
  private readonly pendingApprovals = new Map<string, () => void>();
  private readonly releaseStop: () => void;
  private readonly streamPort: AcpStreamPort;
  private readonly permissionPort: AcpPermissionPort;
  /** Hook kanal subagent engine (null bila descriptor tidak punya); port-nya hidup di closure. */
  private readonly subagents: AcpSubagentHooks | null;

  constructor(
    private readonly descriptor: AcpEngineDescriptor,
    private readonly options: AcpSessionOptions,
  ) {
    this.cwd = resolvePath(options.workingDirectory);
    this.acpSessionId = options.resumeSessionId ?? null;
    this.policyState = descriptor.policyFromSessionMode(undefined);
    this.releaseStop = descriptor.registerStop(options.sessionId, () => this.stopTurn());
    const subagentPort: AcpSubagentPort = {
      emit: (turn, type, payload) => this.emit(turn, type, payload),
      enqueue: (task) => this.enqueue(task),
      appendNow: (turn, type, payload) => this.appendNow(turn, type, payload),
    };
    this.subagents =
      descriptor.createSubagents?.({
        // Update anak dipetakan persis seperti sesi induk, jadi hook-nya dari descriptor yang sama.
        streamHooks: descriptor.streamHooks,
        port: subagentPort,
        isReplaying: () => this.replaying,
        openChildSession: () => this.options.openChildSession,
        sessionStore: () => this.options.sessionStore,
        workingDirectory: this.cwd,
        logger: this.options.logger,
      }) ?? null;
    this.streamPort = {
      // Hook per engine (sumber nama tool, pemetaan, filter judul) untuk stream generik.
      ...descriptor.streamHooks,
      workingDirectory: this.cwd,
      tools: this.tools,
      emit: (turn, type, payload) => this.emit(turn, type, payload),
      persist: (task, what) => this.persist(task, what),
      onSessionTitle: (title) => this.options.onSessionTitle?.(title),
      saveToolPart: async (turn, key, status, output) => {
        const store = this.options.sessionStore;
        const record = this.tools.get(key);
        if (!store || !record) return;
        await saveExternalToolPart(store, {
          sessionId: this.options.sessionId,
          messageId: turn.assistantMessageId,
          callId: key,
          record: {
            partId: record.partId,
            startedAt: record.startedAt,
            tool: record.tool,
            input: record.input,
          },
          status,
          output,
        });
      },
    };
    this.permissionPort = {
      ...this.streamPort,
      policy: () => this.policyState,
      autoAllows: (policy, kind) => descriptor.autoAllows(policy, kind),
      interactionPrefix: descriptor.interactionPrefix,
      optionFallbacks: descriptor.permissionOptionFallbacks,
      // Hook opsional descriptor: penyempurnaan pilihan opsi izin dari opsi nyata (Q9).
      ...(descriptor.selectPermissionOption
        ? { selectPermissionOption: descriptor.selectPermissionOption }
        : {}),
      // Hook opsional descriptor: field tambahan respons kartu pertanyaan (wire format engine).
      ...(descriptor.questionAnswerExtras
        ? { questionAnswerExtras: descriptor.questionAnswerExtras }
        : {}),
      registerInteraction: (interactionId, responder) =>
        descriptor.registerInteraction(interactionId, responder),
      pendingInteractions: this.pendingInteractions,
      pendingApprovals: this.pendingApprovals,
    };
  }

  get busy(): boolean {
    return this.turn !== null;
  }

  get idle(): Promise<void> {
    return this.turnDone;
  }

  get activeTurnId(): TurnId | undefined {
    return this.turn?.turnId;
  }

  get lastTurnId(): TurnId | undefined {
    return this.lastTurn?.turnId;
  }

  /** `true` after `session/load` failed and a fresh engine session replaced it. */
  get resumeFailed(): boolean {
    return this.resumeFailedFlag;
  }

  get policy(): AcpPolicy {
    return this.policyState;
  }

  /**
   * Sets the session policy. Takes effect for the next permission request immediately (no
   * respawn); the agent mode is applied when the next turn starts. Moving to full access
   * approves the dialogs that are still open.
   */
  setPolicy(policy: AcpPolicy): void {
    this.policyState = policy;
    if (policy.autoAllow === "all") {
      for (const approve of [...this.pendingApprovals.values()]) approve();
    }
  }

  admitPrompt(input: string, options: AcpAdmitOptions): PromptAdmissionReceipt {
    const label = this.descriptor.agentLabel;
    if (this.closed) throw new Error(`${label} session is closed`);
    if (this.turn) throw new Error(`An ${label} turn is still running`);

    const turnId = options.turnId ?? createTurnId();
    const queryId = options.queryId ?? createQueryId();
    const traceContext: TraceContext = { ...options.traceContext, turnId, queryId };
    this.turnNumber += 1;
    this.stopRequested = false;

    let resolveTurn!: (result: TurnResult) => void;
    let rejectTurn!: (error: unknown) => void;
    const completion = new Promise<TurnResult>((resolve, reject) => {
      resolveTurn = resolve;
      rejectTurn = reject;
    });
    const turn: AcpActiveTurn = {
      turnId,
      inputId: options.inputId,
      queryId,
      // Caller-provided id keeps the TurnSteerDrained row and the new turn anchored to the same
      // message; the caller then owns the store write.
      userMessageId: options.userMessageId ?? createMessageId(),
      assistantMessageId: createMessageId(),
      traceContext,
      text: "",
      segments: [],
      openText: null,
      openThinking: null,
      toolCallCount: 0,
      startedAt: Date.now(),
      resolve: resolveTurn,
      reject: rejectTurn,
    };
    this.turn = turn;
    this.lastTurn = turn;
    this.turnDone = completion.then(
      () => undefined,
      () => undefined,
    );

    // ModelSelected must precede TurnStarted: the projection records the turn's model at
    // TurnStarted from the config at that moment (same ordering rule as the native runtime).
    if (options.model) {
      // Cold restore membaca entry model sesi, bukan event ini (lihat writeEngineModelSelection).
      const persistedModel = options.model;
      const persistedEffort = options.effort ?? null;
      this.persist(
        () =>
          writeEngineModelSelection(
            this.options.sessionStore,
            this.options.sessionId,
            this.descriptor.providerId,
            { modelId: persistedModel, effort: persistedEffort },
          ),
        "model selection",
      );
      this.emit(turn, SessionEventType.ModelSelected, {
        modelSelection: {
          providerId: this.descriptor.providerId,
          modelId: options.model,
          // Effort ikut di event pemilihan model (pola claude-cli, Q15) supaya proyeksi dan
          // hydration melihat level yang dipakai giliran ini.
          ...(options.effort ? { options: { reasoningLevel: options.effort } } : {}),
        },
      });
    }
    const attachmentMetas = externalAttachmentMetas(options.attachments ?? []);
    if (options.userMessageId === undefined) {
      this.persist(
        () =>
          this.options.sessionStore
            ? saveExternalUserMessage(this.options.sessionStore, {
                agentName: this.descriptor.agentName,
                sessionId: this.options.sessionId,
                messageId: turn.userMessageId,
                createdAt: turn.startedAt,
                text: input,
                attachments: attachmentMetas,
                turnId: turn.turnId,
                ...(options.inputId ? { sourceCommandId: options.inputId } : {}),
              })
            : Promise.resolve(),
        "user message",
      );
    }
    this.emit(turn, SessionEventType.TurnStarted, {
      input: options.displayInput ?? input,
      inputId: options.inputId,
      queryId,
      messageId: turn.userMessageId,
      turnNumber: this.turnNumber,
      inputOrigin: "desktop",
      executionStartedAt: turn.startedAt,
      ...(attachmentMetas.length > 0 ? { attachments: attachmentMetas } : {}),
    });
    void this.runTurn(turn, input, options);
    return { kind: "started", completion, turnId };
  }

  /**
   * Stop / send-now preemption: open permission dialogs are settled (cancelled +
   * `PermissionDenied`), then `session/cancel` asks the agent to end the prompt
   * (`stopReason: cancelled`). If it does not within the grace period the whole process tree is
   * killed; the turn still ends cancelled and the next prompt starts a fresh process.
   */
  stopTurn(): void {
    if (!this.turn || this.stopRequested) return;
    this.stopRequested = true;
    for (const cancel of [...this.pendingInteractions]) cancel();
    if (this.proc?.alive && this.acpSessionId) {
      this.proc.client.notify("session/cancel", { sessionId: this.acpSessionId });
    }
    this.stopTimer = setTimeout(() => {
      this.stopTimer = null;
      if (this.turn) this.proc?.kill();
    }, STOP_GRACE_MS);
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.releaseStop();
    // Subagent latar bisa masih berjalan saat sesi ditutup; tutup juga transkrip anaknya.
    this.subagents?.closeAll("cancelled");
    const proc = this.proc;
    this.proc = null;
    this.ready = null;
    if (this.stopTimer !== null) clearTimeout(this.stopTimer);
    proc?.kill();
    if (proc) await proc.exited;
  }

  // -- process ----------------------------------------------------------------

  private ensureReady(): Promise<void> {
    if (this.proc?.alive && this.ready) return this.ready;
    const ready = this.boot().catch((error: unknown) => {
      if (this.ready === ready) this.ready = null;
      this.proc?.kill();
      this.proc = null;
      throw error;
    });
    this.ready = ready;
    return ready;
  }

  /** Spawn, `initialize`, then `session/load` (stored id) or `session/new`. */
  private async boot(): Promise<void> {
    const start = this.options.start ?? this.descriptor.startProcess;
    const proc = await start({
      cwd: this.cwd,
      ...(this.options.env ? { env: this.options.env } : {}),
      ...(this.options.command ? { command: this.options.command } : {}),
      onNotification: (method, params) => this.onNotification(method, params),
      onRequest: (method, params) => this.onRequest(method, params),
    });
    this.proc = proc;
    this.configState = EMPTY_ACP_CONFIG;
    void proc.exited.then(({ error }) => this.onExit(proc, error));
    this.options.logger?.info(`${this.descriptor.agentLabel} process started`, {
      module: this.descriptor.logModule,
      sessionId: this.options.sessionId,
      resumed: this.acpSessionId !== null,
    });

    await proc.client.request("initialize", this.descriptor.initializeParams, BOOT_TIMEOUT_MS);
    let result: Record<string, unknown> | null = null;
    if (this.acpSessionId) {
      // Replayed history arrives as session/update before the result; Fungu already has the
      // transcript, so those updates are dropped while `replaying` is set.
      this.replaying = true;
      try {
        result = asRecord(
          await proc.client.request(
            "session/load",
            { sessionId: this.acpSessionId, cwd: this.cwd, mcpServers: [] },
            BOOT_TIMEOUT_MS,
          ),
        );
      } catch (error) {
        if (!proc.alive) throw error;
        // Engine kehilangan sesi lamanya (klasifikasi galat milik descriptor). Jangan gagalkan
        // giliran: buat sesi baru dan beri tahu controller agar mengirim seluruh riwayat
        // sebagai catch-up.
        if (!(this.descriptor.isSessionLostError?.(error) ?? true)) throw error;
        this.options.logger?.warn(
          `${this.descriptor.agentLabel} session/load failed; starting a fresh session`,
          {
            module: this.descriptor.logModule,
            sessionId: this.options.sessionId,
            error: error instanceof Error ? error.message : String(error),
          },
        );
        this.resumeFailedFlag = true;
        this.acpSessionId = null;
      } finally {
        this.replaying = false;
      }
    }
    if (result === null) {
      result = asRecord(
        await proc.client.request(
          "session/new",
          { cwd: this.cwd, mcpServers: [] },
          BOOT_TIMEOUT_MS,
        ),
      );
      const created = result.sessionId;
      if (typeof created !== "string") {
        throw new Error(`${this.descriptor.agentLabel} session/new returned no sessionId`);
      }
      this.acpSessionId = created;
      this.options.onEngineSessionId?.(created);
    }
    this.configState = this.descriptor.parseConfig(result, this.configState);
  }

  private onExit(proc: AcpProcessHandle, error: string | null): void {
    if (this.proc !== proc) return;
    this.proc = null;
    this.ready = null;
    // Proses mati = semua subagent yang masih berjalan tidak akan pernah selesai.
    this.subagents?.closeAll("cancelled");
    const turn = this.turn;
    if (!turn) return;
    if (this.stopRequested) {
      this.finishTurn(turn, { stopReason: "cancelled" });
      return;
    }
    const classified = this.describeError(error ?? `${this.descriptor.agentLabel} process stopped`);
    this.finishTurn(turn, { stopReason: "error", error: classified });
  }

  // -- turn -------------------------------------------------------------------

  private async runTurn(
    turn: AcpActiveTurn,
    input: string,
    options: AcpAdmitOptions,
  ): Promise<void> {
    try {
      await this.ensureReady();
      if (this.stopRequested) {
        this.finishTurn(turn, { stopReason: "cancelled" });
        return;
      }
      const effectiveModel = await this.applyConfig(options.model, options.effort);
      // Model kosong = pakai model aktif engine; simpan hasil efektifnya supaya sesi yang
      // dibuka ulang dingin tidak kembali ke model default sesi (writeEngineModelSelection).
      if (!options.model && effectiveModel) {
        const persistedModel = effectiveModel;
        const persistedEffort = options.effort ?? this.configState.currentEffortId ?? null;
        this.persist(
          () =>
            writeEngineModelSelection(
              this.options.sessionStore,
              this.options.sessionId,
              this.descriptor.providerId,
              { modelId: persistedModel, effort: persistedEffort },
            ),
          "model selection",
        );
      }
      const proc = this.proc;
      const sessionId = this.acpSessionId;
      if (!proc || !sessionId) throw new Error(`${this.descriptor.agentLabel} process stopped`);
      const prompt = acpPromptBlocks(
        options.contextPrefix ? options.contextPrefix + input : input,
        options.attachments ?? [],
      );
      const response = asRecord(
        await proc.client.request("session/prompt", { sessionId, prompt }),
      );
      // Pembacaan usage lenient: agen boleh menjawab tanpa `usage` sama sekali (Q1).
      const usage = asRecord(response.usage);
      this.finishTurn(turn, {
        stopReason: typeof response.stopReason === "string" ? response.stopReason : "end_turn",
        usage: {
          inputTokens: num(usage.inputTokens),
          outputTokens: num(usage.outputTokens),
          cacheReadTokens: num(usage.cachedReadTokens),
        },
      });
    } catch (error) {
      if (this.turn !== turn) return;
      if (this.stopRequested) {
        this.finishTurn(turn, { stopReason: "cancelled" });
        return;
      }
      // Q16: engine tertentu melaporkan kuota langganan habis lewat data galat prompt;
      // hook descriptor menerjemahkannya (lapisan generik tidak tahu bentuk per engine).
      const quota = this.descriptor.subscriptionQuotaFromError?.(error) ?? null;
      this.finishTurn(turn, {
        stopReason: "error",
        error: this.describeError(error),
        ...(quota ? { quota } : {}),
      });
    }
  }

  private describeError(error: unknown): AcpErrorPayload {
    if (error instanceof AcpTurnError) return { code: error.code, message: error.message };
    if (this.descriptor.isNotInstalledError(error)) return this.descriptor.classifyError("ENOENT");
    if (error instanceof AcpRpcError) return this.descriptor.classifyError(error.message, error.code);
    return this.descriptor.classifyError(error instanceof Error ? error.message : String(error));
  }

  /**
   * Applies the composer's model (through the descriptor), the session's agent mode, and the
   * composer's effort (Q15, only for descriptors with the `selectEffort` hook). The mode
   * switch is generic ACP behavior (`session/set_config_option` `configId:"mode"`); the
   * agent-mode vocabulary comes from the policy mapping. Returns the effective model id.
   */
  private async applyConfig(
    modelId: string | undefined,
    effort: string | undefined,
  ): Promise<string | null> {
    const proc = this.proc;
    const sessionId = this.acpSessionId;
    if (!proc || !sessionId) throw new Error(`${this.descriptor.agentLabel} process stopped`);
    const effective = await this.descriptor.selectModel({
      client: proc.client,
      sessionId,
      requestedModelId: modelId,
      config: this.configState,
      applyResult: (result) => this.applyConfigResult(result),
    });
    if (effective !== null && this.configState.currentModelId !== effective) {
      this.configState = { ...this.configState, currentModelId: effective };
    }
    const mode = this.policyState.agentMode;
    if (this.configState.currentModeId !== null && mode !== this.configState.currentModeId) {
      const response = asRecord(
        await proc.client.request("session/set_config_option", {
          sessionId,
          configId: "mode",
          value: mode,
        }),
      );
      this.applyConfigResult(response);
      if (this.configState.currentModeId !== mode) {
        this.configState = { ...this.configState, currentModeId: mode };
      }
    }
    // Effort setelah model: engine tertentu menyetel ulang thinking strength saat model
    // diganti (qwen-code `synchronizeSubscriptionThinkingStrength`), jadi nilai model yang
    // menang harus sudah aktif sebelum effort diterapkan.
    if (effort && this.descriptor.selectEffort) {
      const effectiveEffort = await this.descriptor.selectEffort({
        client: proc.client,
        sessionId,
        requestedEffort: effort,
        config: this.configState,
        applyResult: (result) => this.applyConfigResult(result),
      });
      if (effectiveEffort !== null && this.configState.currentEffortId !== effectiveEffort) {
        this.configState = { ...this.configState, currentEffortId: effectiveEffort };
      }
    }
    return effective;
  }

  /** Membaca hasil config terbaru lewat parser engine tanpa kehilangan state sebelumnya. */
  private applyConfigResult(result: Record<string, unknown>): void {
    this.configState = this.descriptor.parseConfig(result, this.configState);
  }

  private onNotification(method: string, params: unknown): void {
    // Kanal subagent engine memakai method sendiri dan bisa tiba tanpa giliran induk aktif
    // (subagent latar selesai setelah prompt induk); hook descriptor mengkonsumsinya.
    if (this.subagents?.onNotification(method, params)) return;
    if (method !== "session/update" || this.replaying) return;
    const update = asRecord(asRecord(params).update);
    handleSessionInfoUpdate(this.streamPort, update);
    const turn = this.turn;
    if (!turn) return;
    // Tracker subagent melihat update induk sebelum dipetakan ke giliran.
    this.subagents?.onParentUpdate(turn, update);
    handleAcpUpdate(this.streamPort, turn, update);
  }

  private onRequest(method: string, params: unknown): Promise<unknown> {
    if (method === "session/request_permission") {
      return handleAcpPermissionRequest(
        this.permissionPort,
        () => (this.replaying ? null : this.turn),
        params,
      );
    }
    return Promise.reject(new AcpRpcError(ACP_METHOD_NOT_FOUND, `Unsupported request: ${method}`));
  }

  private finishTurn(turn: AcpActiveTurn, outcome: TurnOutcome): void {
    if (this.turn !== turn) return;
    this.turn = null;
    if (outcome.quota) this.latestQuota = outcome.quota;
    const cancelled = outcome.stopReason === "cancelled" || this.stopRequested;
    this.stopRequested = false;
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    // Open dialogs are settled before the closing events so the projection drops them.
    for (const cancel of [...this.pendingInteractions]) cancel();
    this.pendingInteractions.clear();
    this.pendingApprovals.clear();
    closeAcpSegments(this.streamPort, turn);

    const error = cancelled ? undefined : outcome.error;
    if (error) {
      this.emit(turn, SessionEventType.TurnError, {
        error: {
          type: this.descriptor.errorType,
          code: error.code,
          message: error.message,
          retryable: this.descriptor.isRetryableError(error.code),
        },
        turnPhase: this.descriptor.resultTurnPhase,
        ...(turn.inputId ? { inputId: turn.inputId } : {}),
      });
    }
    const usage = outcome.usage;
    this.emit(turn, SessionEventType.ModelComplete, {
      content: turn.text,
      stopReason: cancelled ? "cancelled" : outcome.stopReason,
      // Q16: snapshot kuota reaktif terakhir ikut setiap ModelComplete (patch usage v4
      // mengganti kunci utuh; tanpa ini field hilang di giliran berikutnya).
      ...(this.latestQuota ? { engineQuota: this.latestQuota } : {}),
      usage: {
        inputTokens: usage?.inputTokens ?? 0,
        outputTokens: usage?.outputTokens ?? 0,
        totalTokens:
          (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0) + (usage?.cacheReadTokens ?? 0),
        cacheReadTokens: usage?.cacheReadTokens ?? 0,
        cacheWriteTokens: 0,
      },
    });
    const response = error?.message ?? turn.text;
    this.emit(turn, SessionEventType.TurnComplete, {
      response,
      tokenCount: (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0),
      toolCallCount: turn.toolCallCount,
      duration: Date.now() - turn.startedAt,
      inputId: turn.inputId,
      resultType: cancelled ? "cancelled" : error ? "error_during_execution" : "success",
    });
    this.persist(() => this.saveAssistantRow(turn), "assistant message");
    this.tools.clear();

    void this.eventQueue
      .then(() => this.buildTurnResult(turn, response))
      .then(turn.resolve, turn.reject);
  }

  private async saveAssistantRow(turn: AcpActiveTurn): Promise<void> {
    const store = this.options.sessionStore;
    if (!store || (turn.segments.length === 0 && turn.toolCallCount === 0)) return;
    await saveExternalAssistantMessage(store, {
      agentName: this.descriptor.agentName,
      sessionId: this.options.sessionId,
      messageId: turn.assistantMessageId,
      parentId: turn.userMessageId,
      workingDirectory: this.cwd,
      createdAt: turn.startedAt,
      costUsd: null,
      segments: turn.segments,
      turnId: turn.turnId,
    });
  }

  private async buildTurnResult(turn: AcpActiveTurn, response: string): Promise<TurnResult> {
    return {
      response,
      turnId: turn.turnId,
      traceId: turn.traceContext.traceId,
      events: [],
      projection: await this.options.readProjection(),
    };
  }

  // -- events -----------------------------------------------------------------

  /** Membuat event sesi induk; dipakai `emit` dan `appendNow` (subagent sesi anak). */
  private buildEvent(turn: AcpActiveTurn, type: SessionEventType, payload: unknown): SessionEvent {
    return createSessionEvent(type, this.options.sessionId, payload, {
      turnId: turn.turnId,
      traceId: turn.traceContext.traceId,
    });
  }

  /** Serializes appends so event sequence follows the engine's stream order. */
  private emit(turn: AcpActiveTurn, type: SessionEventType, payload: unknown): void {
    const event = this.buildEvent(turn, type, payload);
    this.eventQueue = this.eventQueue
      .then(() => this.options.appendEvent(event, turn.traceContext))
      .catch((error: unknown) => {
        this.options.logger?.warn(
          `${this.descriptor.agentLabel} session event append failed`,
          {
            module: this.descriptor.logModule,
            error: error instanceof Error ? error.message : String(error),
            sessionEventType: type,
          },
        );
      });
  }

  /**
   * Menjalankan tugas async di antrean event sesi induk. Dipakai hook subagent agar pembukaan
   * sesi anak + `SubagentSpawned` berurutan dengan event giliran lain.
   */
  private enqueue(task: () => Promise<void>): void {
    this.eventQueue = this.eventQueue.then(task).catch((error: unknown) => {
      this.options.logger?.warn(`${this.descriptor.agentLabel} session event append failed`, {
        module: this.descriptor.logModule,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  /** Append langsung tanpa antre; hanya dipanggil dari dalam `enqueue`. */
  private appendNow(
    turn: AcpActiveTurn,
    type: SessionEventType,
    payload: unknown,
  ): Promise<void> {
    return this.options.appendEvent(this.buildEvent(turn, type, payload), turn.traceContext);
  }

  private persist(task: () => Promise<void>, what: string): void {
    void task().catch((error: unknown) =>
      this.options.logger?.warn(`${this.descriptor.agentLabel} ${what} persistence failed`, {
        module: this.descriptor.logModule,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}
