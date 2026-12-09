/**
 * opencode chat runtime (docs/fungu/opencode-subscription.md): one long-lived `opencode acp`
 * process per Fungu session, started lazily on the first prompt.
 *
 * Scope: spawn, `initialize`, `session/new`, `session/set_config_option` (model + agent mode),
 * prompt, text/reasoning streaming, tool mapping (`ToolCall*`), permission dialogs by session
 * mode, `ModelComplete`/`TurnComplete`, and the `fungu.opencode.*` errors. It never reads
 * opencode's auth files and never installs anything. Every observable fact goes through
 * `appendEvent`, in stream order, so the v4 projection and session store are reused.
 *
 * The held-prompt queue, send-now and discard live in the controller (T9); this class runs one
 * turn at a time and rejects a second `admitPrompt` while busy.
 *
 * Resume (docs §7): a new process loads the stored opencode session (`session/load`) and drops
 * the replayed history, because Fungu already has the transcript. When load fails the session is
 * recreated and `resumeFailed` tells the controller to send the whole history as catch-up.
 */
import { resolve as resolvePath } from "node:path";
import { AcpRpcError, acpPromptBlocks } from "@zcode/shared/acp";
import {
  ACP_INITIALIZE_PARAMS,
  classifyOpencodeError,
  isOpencodeErrorRetryable,
  opencodePolicyFromSessionMode,
  parseAcpConfigOptions,
  parseOpencodeChildUpdate,
  selectOpencodeModels,
  OPENCODE_CHILD_UPDATE_METHOD,
  OPENCODE_PROVIDER_ID,
  type OpencodeErrorCode,
  type OpencodeModel,
  type OpencodePolicy,
} from "@zcode/shared/opencode";
import {
  OpencodeNotInstalledError,
  startOpencodeAcp,
  type OpencodeAcpProcess,
  type StartOpencodeAcpOptions,
} from "@zcode/shared/opencode/node";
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
  type ExternalEngineAdmitOptions,
  type ExternalEngineControllerDeps,
} from "../external-engine/index.js";
import { registerOpencodeStop } from "./interactionBridge.js";
import {
  OpencodeSubagentTracker,
  type OpencodeSubagentPort,
} from "./opencodeSubagent.js";
import { handlePermissionRequest, type OpencodePermissionPort } from "./opencodePermission.js";
import {
  closeOpencodeSegments,
  handleAcpUpdate,
  handleSessionInfoUpdate,
  opencodeStreamHooks,
  type OpencodeStreamPort,
} from "./opencodeStream.js";
import type { OpencodeActiveTurn, OpencodeToolRecord } from "./opencodeTurn.js";
import { OPENCODE_AGENT_NAME } from "./opencodeTurn.js";
import { writeOpencodeModelSelection } from "./sessionResume.js";

/** Agent name stored on the messages this engine writes (catch-up and labels read it). */
export { OPENCODE_AGENT_NAME };
const LOG_MODULE = "bootstrap.opencode_acp_runtime";
/** How long to wait for the prompt to end after `session/cancel` before killing the process. */
const STOP_GRACE_MS = 5_000;
const BOOT_TIMEOUT_MS = 60_000;

/** A failure with a stable Fungu code, thrown before the prompt reaches opencode. */
class OpencodeTurnError extends Error {
  constructor(
    readonly code: OpencodeErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface OpencodeSessionOptions {
  sessionId: SessionId;
  workingDirectory: string;
  /** opencode session id from a previous process (`session/load`). */
  resumeSessionId?: string | null;
  env?: NodeJS.ProcessEnv;
  /** Explicit binary (tests, override); default = resolved from PATH. */
  command?: string;
  /** Test seam: replaces the real process start. */
  start?: (options: StartOpencodeAcpOptions) => Promise<OpencodeAcpProcess>;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  /** Projection returned in `TurnResult` after the turn's events are appended. */
  readProjection: () => Promise<SessionProjection>;
  sessionStore?: SessionStorePort;
  /**
   * Diteruskan dari ExternalEngineControllerDeps; bila ada, subagent opencode mendapat sesi anak
   * (docs/fungu/subagent-panel-claude.md, bagian opencode).
   */
  openChildSession?: ExternalEngineControllerDeps["openChildSession"];
  logger?: Logger;
  /**
   * Called when a new opencode session id exists, so it can be stored for `session/load` (T10).
   */
  onOpencodeSessionId?: (opencodeSessionId: string) => void;
  /** Judul pertama dari `session_info_update` (D2); controller membatasi jadi sekali per sesi. */
  onSessionTitle?: (title: string) => void;
}

export interface OpencodeAdmitOptions extends ExternalEngineAdmitOptions {
  /** Model id from the composer; empty = keep opencode's active model, else its first model. */
  model?: string;
}

interface TurnOutcome {
  stopReason: string;
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens: number };
  error?: { code: OpencodeErrorCode; message: string };
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export class OpencodeAcpSession {
  private readonly cwd: string;
  private proc: OpencodeAcpProcess | null = null;
  private ready: Promise<void> | null = null;
  private acpSessionId: string | null;
  /** Every model opencode reports (all providers); kept to validate the composer's pick. */
  private availableModels: OpencodeModel[] = [];
  private currentModel: string | null = null;
  private currentAgentMode: string | null = null;
  private policyState: OpencodePolicy = opencodePolicyFromSessionMode(undefined);
  /** Set when `session/load` failed: opencode lost the history, so catch-up must send it all. */
  private resumeFailedFlag = false;
  /** While `session/load` replays history its updates are dropped: Fungu already has them. */
  private replaying = false;
  private turn: OpencodeActiveTurn | null = null;
  private lastTurn: OpencodeActiveTurn | null = null;
  private turnDone: Promise<void> = Promise.resolve();
  private turnNumber = 0;
  private stopRequested = false;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private eventQueue: Promise<void> = Promise.resolve();
  /** Tool calls of the running turn (toolCallId -> record), cleared when the turn ends. */
  private readonly tools = new Map<string, OpencodeToolRecord>();
  private readonly pendingInteractions = new Set<() => void>();
  private readonly pendingApprovals = new Map<string, () => void>();
  private readonly releaseStop: () => void;
  private readonly streamPort: OpencodeStreamPort;
  private readonly permissionPort: OpencodePermissionPort;
  /** Tracker subagent; cwd baru diketahui di konstruktor, jadi dibuat di sana. */
  private readonly subagents: OpencodeSubagentTracker;
  private readonly subagentPort: OpencodeSubagentPort;

  constructor(private readonly options: OpencodeSessionOptions) {
    this.cwd = resolvePath(options.workingDirectory);
    this.acpSessionId = options.resumeSessionId ?? null;
    this.releaseStop = registerOpencodeStop(options.sessionId, () => this.stopTurn());
    this.subagents = new OpencodeSubagentTracker({
      openChildSession: () => this.options.openChildSession,
      sessionStore: () => this.options.sessionStore,
      workingDirectory: this.cwd,
      logger: this.options.logger,
    });
    this.subagentPort = {
      emit: (turn, type, payload) => this.emit(turn, type, payload),
      enqueue: (task) => this.enqueue(task),
      appendNow: (turn, type, payload) => this.appendNow(turn, type, payload),
    };
    this.streamPort = {
      // Hook khusus opencode (sumber nama tool, pemetaan, filter judul) untuk stream generik.
      ...opencodeStreamHooks,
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

  /** `true` after `session/load` failed and a fresh opencode session replaced it. */
  get resumeFailed(): boolean {
    return this.resumeFailedFlag;
  }

  get policy(): OpencodePolicy {
    return this.policyState;
  }

  /**
   * Sets the session policy. Takes effect for the next permission request immediately (no
   * respawn); the agent mode (`build`/`plan`) is applied when the next turn starts. Moving to
   * full access approves the dialogs that are still open.
   */
  setPolicy(policy: OpencodePolicy): void {
    this.policyState = policy;
    if (policy.autoAllow === "all") {
      for (const approve of [...this.pendingApprovals.values()]) approve();
    }
  }

  admitPrompt(input: string, options: OpencodeAdmitOptions): PromptAdmissionReceipt {
    if (this.closed) throw new Error("opencode session is closed");
    if (this.turn) throw new Error("An opencode turn is still running");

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
    const turn: OpencodeActiveTurn = {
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
    // TurnStarted from the config at that moment (same ordering rule as the Claude runtime).
    if (options.model) {
      // Cold restore membaca entry model sesi, bukan event ini (lihat writeOpencodeModelSelection).
      const persistedModel = options.model;
      this.persist(
        () =>
          writeOpencodeModelSelection(
            this.options.sessionStore,
            this.options.sessionId,
            persistedModel,
          ),
        "model selection",
      );
      this.emit(turn, SessionEventType.ModelSelected, {
        modelSelection: { providerId: OPENCODE_PROVIDER_ID, modelId: options.model },
      });
    }
    const attachmentMetas = externalAttachmentMetas(options.attachments ?? []);
    if (options.userMessageId === undefined) {
      this.persist(
        () =>
          this.options.sessionStore
            ? saveExternalUserMessage(this.options.sessionStore, {
                agentName: OPENCODE_AGENT_NAME,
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
   * `PermissionDenied`), then `session/cancel` asks opencode to end the prompt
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
    this.subagents.closeAll(this.subagentPort, "cancelled");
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
    const start = this.options.start ?? startOpencodeAcp;
    const proc = await start({
      cwd: this.cwd,
      ...(this.options.env ? { env: this.options.env } : {}),
      ...(this.options.command ? { command: this.options.command } : {}),
      onNotification: (method, params) => this.onNotification(method, params),
      onRequest: (method, params) => this.onRequest(method, params),
    });
    this.proc = proc;
    this.currentModel = null;
    this.currentAgentMode = null;
    void proc.exited.then(({ error }) => this.onExit(proc, error));
    this.options.logger?.info("opencode process started", {
      module: LOG_MODULE,
      sessionId: this.options.sessionId,
      resumed: this.acpSessionId !== null,
    });

    await proc.client.request("initialize", ACP_INITIALIZE_PARAMS, BOOT_TIMEOUT_MS);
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
        // Bug: v2.4.3 menjawab `-32602 session not found` bila sesi lama sudah hilang. Jangan
        // gagalkan giliran: buat sesi baru dan beri tahu controller agar mengirim seluruh riwayat
        // sebagai catch-up (spec §7).
        this.options.logger?.warn("opencode session/load failed; starting a fresh session", {
          module: LOG_MODULE,
          sessionId: this.options.sessionId,
          error: error instanceof Error ? error.message : String(error),
        });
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
      if (typeof created !== "string") throw new Error("opencode session/new returned no sessionId");
      this.acpSessionId = created;
      this.options.onOpencodeSessionId?.(created);
    }
    const config = parseAcpConfigOptions(result.configOptions);
    this.availableModels = selectOpencodeModels(config);
    this.currentModel = config.find((o) => o.id === "model")?.currentValue ?? null;
    this.currentAgentMode = config.find((o) => o.id === "mode")?.currentValue ?? null;
  }

  private onExit(proc: OpencodeAcpProcess, error: string | null): void {
    if (this.proc !== proc) return;
    this.proc = null;
    this.ready = null;
    // Proses mati = semua subagent yang masih berjalan tidak akan pernah selesai.
    this.subagents.closeAll(this.subagentPort, "cancelled");
    const turn = this.turn;
    if (!turn) return;
    if (this.stopRequested) {
      this.finishTurn(turn, { stopReason: "cancelled" });
      return;
    }
    const classified = classifyOpencodeError(error ?? "opencode process stopped");
    this.finishTurn(turn, { stopReason: "error", error: classified });
  }

  // -- turn -------------------------------------------------------------------

  private async runTurn(
    turn: OpencodeActiveTurn,
    input: string,
    options: OpencodeAdmitOptions,
  ): Promise<void> {
    try {
      await this.ensureReady();
      if (this.stopRequested) {
        this.finishTurn(turn, { stopReason: "cancelled" });
        return;
      }
      await this.applyConfig(options.model);
      // model kosong = pakai model aktif opencode; simpan hasil efektifnya supaya sesi yang
      // dibuka ulang dingin tidak kembali ke model default sesi (lihat
      // writeOpencodeModelSelection).
      if (!options.model && this.currentModel) {
        const effectiveModel = this.currentModel;
        this.persist(
          () =>
            writeOpencodeModelSelection(
              this.options.sessionStore,
              this.options.sessionId,
              effectiveModel,
            ),
          "model selection",
        );
      }
      const proc = this.proc;
      const sessionId = this.acpSessionId;
      if (!proc || !sessionId) throw new Error("opencode process stopped");
      const prompt = acpPromptBlocks(
        options.contextPrefix ? options.contextPrefix + input : input,
        options.attachments ?? [],
      );
      const response = asRecord(
        await proc.client.request("session/prompt", { sessionId, prompt }),
      );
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
      this.finishTurn(turn, { stopReason: "error", error: this.describeError(error) });
    }
  }

  private describeError(error: unknown): { code: OpencodeErrorCode; message: string } {
    if (error instanceof OpencodeTurnError) return { code: error.code, message: error.message };
    if (error instanceof OpencodeNotInstalledError) return classifyOpencodeError("ENOENT");
    if (error instanceof AcpRpcError) return classifyOpencodeError(error.message, error.code);
    return classifyOpencodeError(error instanceof Error ? error.message : String(error));
  }

  /** Applies the composer's model (any provider opencode reports) and the session's agent mode. */
  private async applyConfig(modelId: string | undefined): Promise<void> {
    const proc = this.proc;
    const sessionId = this.acpSessionId;
    if (!proc || !sessionId) throw new Error("opencode process stopped");
    if (this.availableModels.length === 0) {
      throw new OpencodeTurnError(
        "fungu.opencode.modelNotFound",
        "opencode did not report any model. Check your opencode setup, then retry.",
      );
    }
    const wanted =
      modelId && modelId !== ""
        ? modelId
        : (this.currentModel ?? this.availableModels[0]?.value ?? "");
    if (!this.availableModels.some((model) => model.value === wanted)) {
      throw new OpencodeTurnError(
        "fungu.opencode.modelNotFound",
        "This model is not offered by your opencode. Pick another model and retry.",
      );
    }
    if (wanted !== this.currentModel) {
      // v2.4.3: `session/set_config_option` answers with the full `configOptions`; that response
      // is the source of `currentValue` (T0), never an assumption that the switch succeeded.
      const response = asRecord(
        await proc.client.request("session/set_config_option", {
          sessionId,
          configId: "model",
          value: wanted,
        }),
      );
      this.applyConfigOptions(response.configOptions);
      if (this.currentModel !== wanted) this.currentModel = wanted;
    }
    const mode = this.policyState.agentMode;
    if (this.currentAgentMode !== null && mode !== this.currentAgentMode) {
      const response = asRecord(
        await proc.client.request("session/set_config_option", {
          sessionId,
          configId: "mode",
          value: mode,
        }),
      );
      this.applyConfigOptions(response.configOptions);
      if (this.currentAgentMode !== mode) this.currentAgentMode = mode;
    }
  }

  /** Reads a fresh `configOptions` response (T0) without losing the available-model list. */
  private applyConfigOptions(value: unknown): void {
    const config = parseAcpConfigOptions(value);
    if (config.length === 0) return;
    this.availableModels = selectOpencodeModels(config);
    this.currentModel = config.find((o) => o.id === "model")?.currentValue ?? this.currentModel;
    this.currentAgentMode = config.find((o) => o.id === "mode")?.currentValue ?? this.currentAgentMode;
  }

  private onNotification(method: string, params: unknown): void {
    // Kanal anak opencode memakai method sendiri, bisa tiba tanpa giliran induk aktif
    // (subagent latar selesai setelah prompt induk). docs/fungu/subagent-panel-claude.md.
    if (method === OPENCODE_CHILD_UPDATE_METHOD) {
      if (this.replaying) return;
      const child = parseOpencodeChildUpdate(params);
      if (child) this.subagents.onChildUpdate(this.subagentPort, child);
      return;
    }
    if (method !== "session/update" || this.replaying) return;
    const update = asRecord(asRecord(params).update);
    handleSessionInfoUpdate(this.streamPort, update);
    const turn = this.turn;
    if (!turn) return;
    // Tracker mengenali tool `subagent` dan penghubung `rawOutput.metadata.sessionID` sebelum
    // update dipetakan ke giliran induk.
    this.subagents.onParentUpdate(this.subagentPort, turn, update);
    handleAcpUpdate(this.streamPort, turn, update);
  }

  private onRequest(method: string, params: unknown): Promise<unknown> {
    if (method === "session/request_permission") {
      return handlePermissionRequest(
        this.permissionPort,
        () => (this.replaying ? null : this.turn),
        params,
      );
    }
    return Promise.reject(new AcpRpcError(-32601, `Unsupported request: ${method}`));
  }

  private finishTurn(turn: OpencodeActiveTurn, outcome: TurnOutcome): void {
    if (this.turn !== turn) return;
    this.turn = null;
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
    closeOpencodeSegments(this.streamPort, turn);

    const error = cancelled ? undefined : outcome.error;
    if (error) {
      this.emit(turn, SessionEventType.TurnError, {
        error: {
          type: "fungu.opencode.error",
          code: error.code,
          message: error.message,
          retryable: isOpencodeErrorRetryable(error.code),
        },
        turnPhase: "opencode_result",
        ...(turn.inputId ? { inputId: turn.inputId } : {}),
      });
    }
    const usage = outcome.usage;
    this.emit(turn, SessionEventType.ModelComplete, {
      content: turn.text,
      stopReason: cancelled ? "cancelled" : outcome.stopReason,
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

  private async saveAssistantRow(turn: OpencodeActiveTurn): Promise<void> {
    const store = this.options.sessionStore;
    if (!store || (turn.segments.length === 0 && turn.toolCallCount === 0)) return;
    await saveExternalAssistantMessage(store, {
      agentName: OPENCODE_AGENT_NAME,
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

  private async buildTurnResult(turn: OpencodeActiveTurn, response: string): Promise<TurnResult> {
    return {
      response,
      turnId: turn.turnId,
      traceId: turn.traceContext.traceId,
      events: [],
      projection: await this.options.readProjection(),
    };
  }

  // -- events -----------------------------------------------------------------

  /** Membuat event sesi induk; dipakai `emit` dan `appendNow` (subagent sesi anak, O3). */
  private buildEvent(turn: OpencodeActiveTurn, type: SessionEventType, payload: unknown): SessionEvent {
    return createSessionEvent(type, this.options.sessionId, payload, {
      turnId: turn.turnId,
      traceId: turn.traceContext.traceId,
    });
  }

  /** Serializes appends so event sequence follows the opencode stream order. */
  private emit(turn: OpencodeActiveTurn, type: SessionEventType, payload: unknown): void {
    const event = this.buildEvent(turn, type, payload);
    this.eventQueue = this.eventQueue
      .then(() => this.options.appendEvent(event, turn.traceContext))
      .catch((error: unknown) => {
        this.options.logger?.warn("opencode session event append failed", {
          module: LOG_MODULE,
          error: error instanceof Error ? error.message : String(error),
          sessionEventType: type,
        });
      });
  }

  /**
   * Menjalankan tugas async di antrean event sesi induk. Dipakai tracker subagent agar
   * `openChildSession` + `SubagentSpawned` berurutan dengan event giliran lain (O3).
   */
  private enqueue(task: () => Promise<void>): void {
    this.eventQueue = this.eventQueue.then(task).catch((error: unknown) => {
      this.options.logger?.warn("opencode session event append failed", {
        module: LOG_MODULE,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  /** Append langsung tanpa antre; hanya dipanggil dari dalam `enqueue`. */
  private appendNow(
    turn: OpencodeActiveTurn,
    type: SessionEventType,
    payload: unknown,
  ): Promise<void> {
    return this.options.appendEvent(this.buildEvent(turn, type, payload), turn.traceContext);
  }

  private persist(task: () => Promise<void>, what: string): void {
    void task().catch((error: unknown) =>
      this.options.logger?.warn(`opencode ${what} persistence failed`, {
        module: LOG_MODULE,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}
