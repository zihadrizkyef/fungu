/**
 * Claude chat runtime (docs/claude-subscription.md): one long-lived `claude -p` stream-json
 * process per session. Ported and trimmed from the archived Fungu adapter
 * (branch arsip/fungu-2026-11-24, `claudeChatSession.ts`).
 *
 * It never reads tokens or login files and never calls the API itself. Every observable fact
 * goes through `appendEvent`, in stream order, so the v4 projection, session store, and the
 * permission dialog are reused as-is. Stream mapping, permission bridging, and steer
 * anchoring live in sibling modules (`claudeChatStream`, `claudeChatControl`,
 * `claudeChatAutoStart`).
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  CLAUDE_CLI_PROVIDER_ID,
  CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE,
  ClaudeLineSplitter,
  buildClaudeChatArgs,
  classifyClaudeChatError,
  claudeControlRequestLine,
  claudePermissionModeFromSessionMode,
  claudeUserMessageLine,
  parseClaudeLine,
  readClaudeAssistantCallUsage,
  readClaudeQuota,
  readClaudeStreamDelta,
  readClaudeTurnResult,
  sameClaudePermissionMode,
  sanitizeClaudeChatEnv,
  type ClaudeQuotaSnapshot,
  type ClaudeTurnResult,
} from "@zcode/shared/claude-cli";
import {
  SessionEventType,
  createMessageId,
  createQueryId,
  createSessionEvent,
  createTurnId,
  type MessageId,
  type QueryId,
  type SessionEvent,
  type SessionInputPromotedPayload,
  type TraceContext,
  type TurnId,
  type TurnSteerDrainedPayload,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt, TurnResult } from "@zcode/core";
import type { ClaudeAdmitOptions, ClaudeChatRuntime, ClaudeChatSessionOptions } from "./contract.js";
import { registerClaudeStop, syncClaudeLivePermissionMode } from "./interactionBridge.js";
import { claudeAttachmentMetas } from "./transcriptPersistence.js";
import {
  closeClaudeSegments,
  handleClaudeDelta,
  handleClaudeToolResult,
  handleClaudeToolUse,
  type ClaudeStreamPort,
} from "./claudeChatStream.js";
import { handleClaudeControlRequest, type ClaudeControlPort } from "./claudeChatControl.js";
import {
  LOG_MODULE,
  STEER_DELIVERY_GRACE_MS,
  SteerDeliveryBook,
  steeredWrite,
  type AutoStartPort,
} from "./claudeChatAutoStart.js";
import {
  backgroundTaskPayload,
  ClaudeBackgroundTasks,
  type ClaudeBackgroundTaskChange,
} from "./claudeBackgroundTasks.js";
import { ClaudeQuotaTracker } from "./claudeChatQuota.js";
import { ClaudeSubagentTracker, parentHandbackText } from "./claudeChatSubagent.js";
import type { ActiveTurn, ClaudeToolRecord } from "./claudeChatTurn.js";
import {
  saveClaudeAssistantRow,
  saveClaudeToolRow,
  saveClaudeUserRow,
  type ClaudeTranscriptContext,
} from "./claudeChatTranscript.js";
import { externalSourcedIntent } from "../external-engine/index.js";
import { killClaudeProcessTree, trackClaudeProcess } from "./claudeChatProcess.js";
import { writeClaudeModelSelection } from "./sessionResume.js";

/** How long to wait for `result` after `interrupt` before killing the process tree. */
const STOP_GRACE_MS = 5_000;
/** How long to wait for a `set_permission_mode` ack before treating the switch as failed. */
const PERMISSION_SWITCH_TIMEOUT_MS = 5_000;
/** How long to wait for the CLI's own title generator (docs/fungu/session-title-ai.md). */
const SESSION_TITLE_TIMEOUT_MS = 45_000;
const STDERR_LIMIT = 2_000;

export class ClaudeChatSession implements ClaudeChatRuntime {
  private readonly child: ChildProcess;
  private readonly splitter = new ClaudeLineSplitter();
  private eventQueue: Promise<void> = Promise.resolve();
  private stderrTail = "";
  private claudeSessionId: string | null;
  private turn: ActiveTurn | null = null;
  /** Most recently started turn (running or ended); queue drain needs its id for payloads. */
  private lastTurn: ActiveTurn | null = null;
  private turnDone: Promise<void> = Promise.resolve();
  private turnNumber = 0;
  private stopRequested = false;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private exited = false;
  private killed = false;
  private requestSeq = 0;
  private currentModel: string | null;
  private currentEffort: string | null;
  /** Permission mode the CLI process currently runs with (`null` = CLI default = Manual). */
  private currentPermissionMode: string | null;
  /**
   * Permission mode yang diminta sesi (`null` = default CLI). Berbeda dari
   * `currentPermissionMode` selama masuk `bypassPermissions` masih menunggu spawn ulang:
   * selisih itu ditutup dengan auto-allow `can_use_tool` (docs/fungu/claude-subscription.md §4).
   */
  private targetPermissionMode: string | null;
  private readonly tools = new Map<string, ClaudeToolRecord>();
  private readonly pendingInteractions = new Set<() => void>();
  /** Izin menggantung yang bisa dijawab otomatis saat target berubah ke Full access. */
  private readonly pendingApprovals = new Map<string, () => void>();
  /** Pending control_request responses keyed by request id (permission acks and title replies). */
  private readonly pendingControlResponses = new Map<
    string,
    (response: Record<string, unknown> | null) => void
  >();
  private readonly releaseStop: () => void;
  private readonly steer: SteerDeliveryBook;
  private steerGraceTimer: ReturnType<typeof setTimeout> | null = null;
  private quiesceResolve: (() => void) | null = null;
  private quiescePromise: Promise<void> = Promise.resolve();
  // Fungu: kuota langganan Claude dari `rate_limit_event` terakhir (docs/fungu/kuota-claude.md).
  // Fakta akun per sesi: diperbarui CLI tiap giliran, dikirim ke proyeksi lewat ModelComplete.
  private latestQuota: ClaudeQuotaSnapshot | null = null;
  /** Fakta kuota giliran ini (docs/fungu/claude-quota-continue.md). */
  private readonly quota = new ClaudeQuotaTracker();
  /** Subagent Claude berjalan di proses yang sama: aktivitasnya dipetakan ke baris induk. */
  private readonly subagents = new ClaudeSubagentTracker({
    openChildSession: () => this.options.openChildSession,
    sessionStore: () => this.options.sessionStore,
    workingDirectory: () => this.options.workingDirectory,
    logger: () => this.options.logger,
  });
  /** Task background (Bash/subagent `run_in_background`) dari `background_tasks_changed`; per proses. */
  private readonly backgroundTasks = new ClaudeBackgroundTasks();
  /** Konteks penulisan transkrip; `options` tetap privat. */
  private readonly transcript: ClaudeTranscriptContext;
  readonly exitedPromise: Promise<void>;

  constructor(private readonly options: ClaudeChatSessionOptions) {
    this.currentModel = options.model ?? null;
    this.currentEffort = options.effort ?? null;
    this.currentPermissionMode = options.permissionMode ?? null;
    this.targetPermissionMode = options.permissionMode ?? null;
    this.claudeSessionId = options.resumeSessionId ?? null;
    this.transcript = {
      sessionStore: options.sessionStore,
      sessionId: options.sessionId,
      workingDirectory: options.workingDirectory,
    };
    this.child = spawn(
      options.command ?? "claude",
      buildClaudeChatArgs({
        resumeSessionId: options.resumeSessionId,
        model: options.model,
        effort: options.effort,
        permissionMode: options.permissionMode,
        deniedMcpServers: options.deniedMcpServers,
      }),
      {
        cwd: options.workingDirectory,
        // sanitize membuang semua `CLAUDE_CODE_*` warisan, jadi batas pilihan user ditambahkan sesudahnya.
        env: {
          ...sanitizeClaudeChatEnv(options.env ?? process.env),
          ...(options.autoCompactTokens
            ? { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(options.autoCompactTokens) }
            : {}),
        },
        stdio: "pipe",
        windowsHide: true,
      },
    );
    trackClaudeProcess(this.child);
    options.logger?.info("Claude chat process started", {
      module: LOG_MODULE,
      sessionId: options.sessionId,
      resumed: Boolean(options.resumeSessionId),
      model: options.model ?? null,
      permissionMode: this.currentPermissionMode,
    });

    this.child.stdout?.setEncoding("utf8");
    this.child.stderr?.setEncoding("utf8");
    this.child.stdout?.on("data", (chunk: string) => {
      for (const line of this.splitter.push(chunk)) this.handleLine(line);
    });
    this.child.stderr?.on("data", (chunk: string) => {
      this.stderrTail = (this.stderrTail + chunk).slice(-STDERR_LIMIT);
    });
    this.child.stdin?.on("error", () => undefined);

    this.exitedPromise = new Promise<void>((resolve) => {
      this.child.on("error", (error) => {
        this.onExit(error.message);
        resolve();
      });
      this.child.on("close", (code, signal) => {
        const rest = this.splitter.rest();
        if (rest !== null) this.handleLine(rest);
        const error =
          code !== 0 && !this.killed
            ? this.stderrTail.trim() || `claude exited with code ${code ?? signal ?? "?"}`
            : null;
        this.onExit(error);
        resolve();
      });
    });
    this.releaseStop = registerClaudeStop(options.sessionId, () => this.stopTurn());
    this.steer = new SteerDeliveryBook({
      turnActive: () => this.turn !== null,
      turnNumber: () => this.turnNumber,
      model: () => this.currentModel,
      effort: () => this.currentEffort,
      logger: options.logger,
      emit: (turn, type, payload) => this.emit(turn, type, payload),
      beginTurn: (userMessageId) => this.createTrackedTurn(userMessageId),
      onSteerStateChanged: () => this.updateQuiesce(),
    });
  }

  /** Batas auto-compact yang dipakai proses ini sejak spawn. */
  get autoCompactTokens(): number | undefined {
    return this.options.autoCompactTokens || undefined;
  }

  get alive(): boolean {
    return !this.exited && !this.killed;
  }

  /** Permission mode the CLI process currently runs with (`null` = CLI default = Manual). */
  get claudePermissionMode(): string | null {
    return this.currentPermissionMode;
  }

  /** Permission mode yang diminta sesi; `null` = CLI default (Manual). */
  get desiredPermissionMode(): string | null {
    return this.targetPermissionMode;
  }

  /**
   * Menetapkan mode target sesi. Transisi ke `bypassPermissions` langsung menjawab semua
   * izin yang masih menggantung dengan allow — user sudah memilih Full access
   * (docs/fungu/claude-subscription.md §4).
   */
  setDesiredPermissionMode(mode: string | null): void {
    if (sameClaudePermissionMode(this.targetPermissionMode, mode)) return;
    this.targetPermissionMode = mode;
    if (mode === "bypassPermissions") {
      for (const approve of [...this.pendingApprovals.values()]) approve();
    }
  }

  /**
   * Card "Allow and switch to …": izin dan ganti mode sesi dalam satu aksi. Event
   * `SessionModeChanged` + `permissionGrant` membuat proyeksi/config dan chip composer
   * mengikuti; controller (lewat bridge) menerapkan mode ke proses yang hidup.
   */
  grantPermissionMode(turn: ActiveTurn, interactionId: string, mode: "guarded" | "yolo"): void {
    // Satu sumber pemetaan (shared/claude-cli): guarded = `auto`, bukan `acceptEdits`.
    this.setDesiredPermissionMode(claudePermissionModeFromSessionMode(mode));
    syncClaudeLivePermissionMode(this.options.sessionId, mode);
    void this.emitPermissionGrant(turn, interactionId, mode);
  }

  private async emitPermissionGrant(
    turn: ActiveTurn,
    interactionId: string,
    mode: "guarded" | "yolo",
  ): Promise<void> {
    let previousMode = "build";
    let planEnabled = false;
    try {
      const projection = await this.options.readProjection();
      previousMode = projection.mode ?? previousMode;
      planEnabled = projection.planEnabled ?? false;
    } catch {
      // Proyeksi belum tersedia (mis. test stub): pakai nilai default, event tetap terkirim.
    }
    this.emit(turn, SessionEventType.SessionModeChanged, {
      mode,
      previousMode,
      planEnabled,
      source: "command",
      permissionGrant: { interactionId, queueItemIds: [] },
    });
  }

  get busy(): boolean {
    return this.turn !== null;
  }

  get idle(): Promise<void> {
    return this.turnDone;
  }

  /** Turn id of the running turn, for `TurnSteer*` payloads; `undefined` when idle. */
  get activeTurnId(): TurnId | undefined {
    return this.turn?.turnId;
  }

  /** Most recently started turn id; at a turn boundary this is the turn that just ended. */
  get lastTurnId(): TurnId | undefined {
    return this.lastTurn?.turnId;
  }

  /** Steered stdin writes the CLI still owes delivery for. */
  get pendingSteerCount(): number {
    return this.steer.pendingCount;
  }

  /**
   * Pekerjaan background Claude masih menahan proses (docs/fungu/claude-subscription.md,
   * "Pekerjaan background menahan penutupan"). Task yang melewati batas tahan dicatat sekali di log
   * lalu tidak lagi menahan proses.
   */
  get holdsBackgroundWork(): boolean {
    for (const task of this.backgroundTasks.takeNewlyStale()) {
      this.options.logger?.warn("Claude background task exceeded hold limit; no longer blocks idle close", {
        module: LOG_MODULE,
        sessionId: this.options.sessionId,
        taskId: task.taskId,
        taskType: task.taskType,
      });
    }
    return this.backgroundTasks.holdsProcess();
  }

  /**
   * Settles once no turn is running and every steered stdin write has been confirmed
   * delivered (echo) or anchored to a turn. Queue drain must await this before admitting,
   * otherwise a CLI auto-started steer turn would race the drained prompt's stdin write.
   */
  get quiesced(): Promise<void> {
    if (this.quiesceResolve === null) {
      this.quiescePromise = new Promise<void>((resolve) => {
        this.quiesceResolve = resolve;
      });
      this.updateQuiesce();
    }
    return this.quiescePromise;
  }

  /** Resolves the quiesce promise whenever the session became fully quiet. */
  private updateQuiesce(): void {
    if (this.turn !== null || this.steer.pendingCount > 0) return;
    const resolve = this.quiesceResolve;
    if (!resolve) return;
    this.quiesceResolve = null;
    this.quiescePromise = Promise.resolve();
    resolve();
  }

  private cancelSteerGraceTimer(): void {
    if (this.steerGraceTimer === null) return;
    clearTimeout(this.steerGraceTimer);
    this.steerGraceTimer = null;
  }

  /**
   * Steers written before the turn ended but not echoed/synthesized within the grace window
   * were merged into the finished turn — drop them so a later auto-start anchors correctly.
   * Only the pre-end snapshot is dropped; steers written after it stay pending.
   */
  private armSteerGraceTimer(writtenBeforeEnd: number): void {
    this.cancelSteerGraceTimer();
    if (writtenBeforeEnd === 0) return;
    this.steerGraceTimer = setTimeout(() => {
      this.steerGraceTimer = null;
      if (this.turn !== null) return;
      this.steer.dropMerged(writtenBeforeEnd);
      this.updateQuiesce();
    }, STEER_DELIVERY_GRACE_MS);
  }

  admitPrompt(input: string, options: ClaudeAdmitOptions): PromptAdmissionReceipt {
    if (!this.alive) throw new Error("Claude process has stopped");
    if (this.turn) throw new Error("A Claude turn is still running");

    // Queue drain menulis baris user sebelum giliran mulai; turnId-nya ditetapkan di sana (anchor).
    const turnId = options.turnId ?? createTurnId();
    const queryId = options.queryId ?? createQueryId();
    const traceContext: TraceContext = { ...options.traceContext, turnId, queryId };
    this.turnNumber += 1;
    this.stopRequested = false;
    this.cancelSteerGraceTimer();
    // Fakta kuota hanya berlaku untuk satu giliran; giliran baru mulai dari netral.
    this.quota.reset();

    let resolveTurn!: (result: TurnResult) => void;
    let rejectTurn!: (error: unknown) => void;
    const completion = new Promise<TurnResult>((resolve, reject) => {
      resolveTurn = resolve;
      rejectTurn = reject;
    });
    const turn: ActiveTurn = {
      turnId,
      inputId: options.inputId,
      queryId,
      // Caller-provided id keeps the TurnSteerDrained row and the new turn anchored to the
      // same message; the caller then owns the store write (docs/claude-subscription.md §7).
      userMessageId: options.userMessageId ?? createMessageId(),
      assistantMessageId: createMessageId(),
      traceContext,
      text: "",
      segments: [],
      openText: null,
      openThinking: null,
      toolCallCount: 0,
      startedAt: Date.now(),
      userMessagePersisted: options.userMessageId === undefined,
      resolve: resolveTurn,
      reject: rejectTurn,
    };
    this.turn = turn;
    this.lastTurn = turn;
    this.turnDone = completion.then(
      () => undefined,
      () => undefined,
    );

    this.syncModel(options.model, options.effort);
    // Bug 根因：Claude 回合绕过 ZCode runtime，从不发 ModelSelected，会话投影 config 仍是
    // runtime 默认模型（如另一会话刚用的 DeepSeek）；切回该会话时 Composer 按快照恢复成它。
    // 修复：每回合把实际 Claude 选型写入事件日志（同值时投影不产 delta）。
    // 顺序：ModelSelected 必须在 TurnStarted 之前。投影在 TurnStarted 时按当时的 config
    // 记录「本轮模型」并裁决 modelChange marker；若先 TurnStarted，首轮会被记成默认模型，
    // 下一轮就会误显示「Model switched 默认模型 → claude-cli/xxx」，而用户从头到尾只用 Claude。
    if (this.currentModel) {
      // Cold restore membaca entry model sesi, bukan event ini (lihat writeClaudeModelSelection).
      const persistedModel = this.currentModel;
      const persistedEffort = this.currentEffort;
      this.persist(
        () =>
          writeClaudeModelSelection(this.options.sessionStore, this.options.sessionId, {
            modelId: persistedModel,
            effort: persistedEffort,
          }),
        "model selection",
      );
      this.emit(turn, SessionEventType.ModelSelected, {
        modelSelection: {
          providerId: CLAUDE_CLI_PROVIDER_ID,
          modelId: this.currentModel,
          ...(this.currentEffort ? { options: { reasoningLevel: this.currentEffort } } : {}),
        },
      });
    }
    // 附件展示元信息：TurnStarted 与会话存储共用一份，冷/热路径都能显示同一组 chip。
    const attachmentMetas = claudeAttachmentMetas(options.attachments ?? []);
    // User message and TurnStarted go before deltas so the projection has an anchor.
    // Queue-drain turns pass userMessageId: the controller already persisted the store row
    // before TurnSteerDrained, so the pin release never outruns the durable transcript.
    if (turn.userMessagePersisted) {
      this.persist(
        () =>
          saveClaudeUserRow(this.transcript, {
            messageId: turn.userMessageId,
            createdAt: turn.startedAt,
            text: input,
            attachments: attachmentMetas,
            turnId: turn.turnId,
            ...(options.inputId ? { sourceCommandId: options.inputId } : {}),
            ...(options.intent ? { intent: options.intent } : {}),
          }),
        "user message",
      );
    }
    this.emit(
      turn,
      SessionEventType.TurnStarted,
      {
        input: options.displayInput ?? input,
        inputId: options.inputId,
        queryId,
        messageId: turn.userMessageId,
        turnNumber: this.turnNumber,
        inputOrigin: "desktop",
        executionStartedAt: turn.startedAt,
        ...externalSourcedIntent(options.intent),
        ...(attachmentMetas.length > 0 ? { attachments: attachmentMetas } : {}),
      },
    );
    this.write(
      claudeUserMessageLine(
        options.contextPrefix ? options.contextPrefix + input : input,
        (options.attachments ?? []).map((a) => ({
          type: a.type,
          path: a.path,
          content: a.content,
          filename: a.filename,
          mimeType: a.mimeType,
        })),
      ),
    );
    return { kind: "started", completion, turnId };
  }

  /**
   * Steer the running turn (docs/claude-subscription.md §7 guide): persist + emit the user
   * message row now, write it to stdin immediately, and let the CLI merge it at the next
   * tool-call boundary or auto-start a new turn after the current one ends.
   */
  steerPrompt(input: string, options: ClaudeAdmitOptions): void {
    if (!this.alive) throw new Error("Claude process has stopped");
    const turn = this.turn;
    if (!turn) throw new Error("No Claude turn is running");

    const messageId = options.userMessageId ?? createMessageId();
    const pendingInputId = options.intent?.queueItemId ?? options.inputId ?? messageId;
    const sourceCommandId = options.intent?.sourceCommandId ?? options.inputId ?? pendingInputId;
    const attachmentMetas = claudeAttachmentMetas(options.attachments ?? []);

    // Durable row first, same ordering rule as queue drain: the pin release on
    // SessionInputPromoted must never outrun the persisted transcript.
    void saveClaudeUserRow(this.transcript, {
      messageId,
      createdAt: Date.now(),
      text: input,
      attachments: attachmentMetas,
      // Steer digabung ke giliran yang sedang berjalan; anchor ke giliran itu.
      turnId: turn.turnId,
      sourceCommandId,
      ...(options.intent ? { intent: options.intent } : {}),
    }).catch((error: unknown) =>
      this.options.logger?.warn("Claude steered message persistence failed", {
        module: LOG_MODULE,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    this.emit(turn, SessionEventType.TurnSteerDrained, {
      pendingInputIds: [pendingInputId],
      targetTurnId: turn.turnId,
      injectedMessageIds: [messageId],
      drainedInputs: [
        {
          pendingInputId,
          messageId,
          text: options.displayInput ?? input,
          delivery: "guide",
          ...(options.intent ? { intent: options.intent } : {}),
        },
      ],
    } satisfies TurnSteerDrainedPayload);
    this.emit(turn, SessionEventType.SessionInputPromoted, {
      pendingInputId,
      sourceCommandId,
      messageId,
    } satisfies SessionInputPromotedPayload);
    this.steer.push(steeredWrite(messageId, options.displayInput ?? input));
    this.write(
      claudeUserMessageLine(
        options.contextPrefix ? options.contextPrefix + input : input,
        (options.attachments ?? []).map((a) => ({
          type: a.type,
          path: a.path,
          content: a.content,
          filename: a.filename,
          mimeType: a.mimeType,
        })),
      ),
    );
    this.options.logger?.info("Claude turn steered", {
      module: LOG_MODULE,
      sessionId: this.options.sessionId,
      turnId: turn.turnId,
    });
  }

  /** `interrupt` keeps the process alive; if the CLI does not end the turn, kill it. */
  stopTurn(): void {
    if (!this.alive || !this.turn || this.stopRequested) return;
    this.stopRequested = true;
    this.write(claudeControlRequestLine(`fungu-stop-${++this.requestSeq}`, { subtype: "interrupt" }));
    this.stopTimer = setTimeout(() => {
      this.stopTimer = null;
      if (this.turn) this.kill();
    }, STOP_GRACE_MS);
  }

  close(): Promise<void> {
    if (this.exited) return this.exitedPromise;
    this.child.stdin?.end();
    this.kill();
    return this.exitedPromise;
  }

  // ── stdin ──────────────────────────────────────────────────────────────

  private write(line: string): void {
    if (this.exited) return;
    this.child.stdin?.write(line);
  }

  /** Model change → `set_model`; effort change → `apply_flag_settings.effortLevel`. */
  private syncModel(model?: string, effort?: string): void {
    if (model && model !== this.currentModel) {
      this.write(
        claudeControlRequestLine(`fungu-set-model-${++this.requestSeq}`, {
          subtype: "set_model",
          model,
        }),
      );
      this.currentModel = model;
    }
    if (effort && effort !== this.currentEffort) {
      this.write(
        claudeControlRequestLine(`fungu-set-effort-${++this.requestSeq}`, {
          subtype: "apply_flag_settings",
          settings: { effortLevel: effort },
        }),
      );
      this.currentEffort = effort;
    }
  }

  /**
   * Resolves a pending `control_request` from a `control_response` line. Acks for
   * fire-and-forget requests (`set_model`, `apply_flag_settings`) have no entry and are ignored.
   */
  private resolveControlResponse(raw: Record<string, unknown>): void {
    const response =
      typeof raw.response === "object" && raw.response !== null
        ? (raw.response as Record<string, unknown>)
        : null;
    const requestId = typeof response?.request_id === "string" ? response.request_id : "";
    const settle = requestId !== "" ? this.pendingControlResponses.get(requestId) : undefined;
    if (!settle) return;
    this.pendingControlResponses.delete(requestId);
    settle(response);
  }

  /**
   * Switches the CLI permission mode mid-session via `set_permission_mode` (docs/fungu/
   * claude-subscription.md §4). Resolves `true` only on a CLI success ack; `false` on error,
   * exit, or timeout — the controller then respawns the process with the target mode. Entering
   * `bypassPermissions` from here is always refused by the CLI (`bypass_not_launched`), so the
   * controller never asks and respawns directly.
   */
  async syncPermissionMode(targetMode: string): Promise<boolean> {
    if (!this.alive) return false;
    if (sameClaudePermissionMode(this.currentPermissionMode, targetMode)) return true;
    const requestId = `fungu-perm-${++this.requestSeq}`;
    let resolveAck!: (ok: boolean) => void;
    const acked = new Promise<boolean>((resolve) => {
      resolveAck = resolve;
    });
    const timer = setTimeout(() => {
      this.pendingControlResponses.delete(requestId);
      resolveAck(false);
    }, PERMISSION_SWITCH_TIMEOUT_MS);
    this.pendingControlResponses.set(requestId, (response) => {
      clearTimeout(timer);
      this.pendingControlResponses.delete(requestId);
      resolveAck(response?.subtype === "success");
    });
    this.write(
      claudeControlRequestLine(requestId, { subtype: "set_permission_mode", mode: targetMode }),
    );
    const ok = await acked;
    if (ok) this.currentPermissionMode = targetMode;
    return ok;
  }

  /**
   * Minta judul sesi ke generator judul milik CLI sendiri (docs/fungu/session-title-ai.md).
   * `persist: true` membuat CLI menulis `ai-title` ke transkrip sesinya, jadi judul di Fungu
   * sama dengan yang ditampilkan Claude CLI. `null` = CLI tidak mendukung / gagal / batas waktu;
   * percakapan tidak boleh ikut gagal.
   */
  async generateSessionTitle(description: string): Promise<string | null> {
    if (!this.alive) return null;
    const requestId = `fungu-title-${++this.requestSeq}`;
    let resolveTitle!: (title: string | null) => void;
    const answered = new Promise<string | null>((resolve) => {
      resolveTitle = resolve;
    });
    const timer = setTimeout(() => {
      this.pendingControlResponses.delete(requestId);
      resolveTitle(null);
    }, SESSION_TITLE_TIMEOUT_MS);
    this.pendingControlResponses.set(requestId, (response) => {
      clearTimeout(timer);
      this.pendingControlResponses.delete(requestId);
      if (response?.subtype !== "success") {
        resolveTitle(null);
        return;
      }
      const body =
        typeof response.response === "object" && response.response !== null
          ? (response.response as Record<string, unknown>)
          : null;
      const title = typeof body?.title === "string" ? body.title.trim() : "";
      resolveTitle(title === "" ? null : title);
    });
    this.write(
      claudeControlRequestLine(requestId, {
        subtype: "generate_session_title",
        description,
        persist: true,
      }),
    );
    return answered;
  }

  // ── events ─────────────────────────────────────────────────────────────

  /** Membuat event sesi induk; dipakai `emit` dan `appendNow` (subagent sesi anak, H5). */
  private buildEvent(turn: ActiveTurn, type: SessionEventType, payload: unknown): SessionEvent {
    return createSessionEvent(type, this.options.sessionId, payload, {
      turnId: turn.turnId,
      traceId: turn.traceContext.traceId,
    });
  }

  /** Serializes appends so event sequence follows the Claude stream order. */
  private emit(turn: ActiveTurn, type: SessionEventType, payload: unknown): void {
    const event = this.buildEvent(turn, type, payload);
    this.eventQueue = this.eventQueue
      .then(() => this.options.appendEvent(event, turn.traceContext))
      .catch((error: unknown) => {
        this.options.logger?.warn("Claude session event append failed", {
          module: LOG_MODULE,
          error: error instanceof Error ? error.message : String(error),
          sessionEventType: type,
        });
      });
  }

  /**
   * Menjalankan tugas async di antrean event sesi induk. Dipakai tracker subagent agar
   * `openChildSession` + `SubagentSpawned` berurutan dengan event giliran lain (H5).
   */
  private enqueue(task: () => Promise<void>): void {
    this.eventQueue = this.eventQueue.then(task).catch((error: unknown) => {
      this.options.logger?.warn("Claude session event append failed", {
        module: LOG_MODULE,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  /** Append langsung tanpa antre; hanya dipanggil dari dalam `enqueue`. */
  private appendNow(turn: ActiveTurn, type: SessionEventType, payload: unknown): Promise<void> {
    return this.options.appendEvent(this.buildEvent(turn, type, payload), turn.traceContext);
  }

  /**
   * Menerjemahkan perubahan task background Claude menjadi event sesi yang sama dengan runtime ZCode
   * (`BackgroundTaskStarted` / `BackgroundTaskCompleted`), supaya `snapshot.backgroundWorks` dan
   * `hasBackgroundWork` benar dan kartu kanvas/sidebar tetap berkilau selama task berjalan
   * (docs/fungu/claude-subscription.md, "Pekerjaan background menahan penutupan").
   *
   * Perubahan sering tiba setelah `result` (tidak ada giliran aktif), jadi event memakai giliran
   * terakhir yang diketahui, seperti tracker subagent memakai giliran saat spawn. Lewat `emit`, jadi
   * tetap berurutan di antrean event sesi.
   */
  private emitBackgroundTaskChange(
    change: ClaudeBackgroundTaskChange,
    endStatus: "completed" | "cancelled" = "completed",
  ): void {
    if (change.started.length === 0 && change.ended.length === 0) return;
    const turn = this.turn ?? this.lastTurn;
    if (!turn) {
      // Belum pernah ada giliran (mis. pesan datang sebelum prompt pertama): tidak ada konteks trace.
      this.options.logger?.warn("Claude background task change dropped: no turn context", {
        module: LOG_MODULE,
        sessionId: this.options.sessionId,
        started: change.started.length,
        ended: change.ended.length,
      });
      return;
    }
    for (const task of change.started) {
      this.emit(turn, SessionEventType.BackgroundTaskStarted, backgroundTaskPayload(task, "running"));
    }
    const completedAt = new Date();
    for (const task of change.ended) {
      this.emit(
        turn,
        SessionEventType.BackgroundTaskCompleted,
        backgroundTaskPayload(task, endStatus, completedAt),
      );
    }
  }

  private persist(task: () => Promise<void>, what: string): void {
    void task().catch((error: unknown) =>
      this.options.logger?.warn(`Claude ${what} persistence failed`, {
        module: LOG_MODULE,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  private readonly streamPort: ClaudeStreamPort = {
    emit: (turn, type, payload) => this.emit(turn, type, payload),
    enqueue: (task) => this.enqueue(task),
    appendNow: (turn, type, payload) => this.appendNow(turn, type, payload),
    persist: (task, what) => this.persist(task, what),
    subagents: this.subagents,
    saveToolPart: (turn, key, status, output) =>
      saveClaudeToolRow(this.transcript, this.tools, turn, key, status, output),
    tools: this.tools,
  };

  private readonly controlPort: ClaudeControlPort = {
    write: (line) => this.write(line),
    emit: (turn, type, payload) => this.emit(turn, type, payload),
    pendingInteractions: this.pendingInteractions,
    pendingApprovals: this.pendingApprovals,
    shouldAutoAllow: () => this.targetPermissionMode === "bypassPermissions",
    grantPermissionMode: (turn, interactionId, mode) =>
      this.grantPermissionMode(turn, interactionId, mode),
  };

  private handleLine(line: string): void {
    const parsed = parseClaudeLine(line);
    if (!parsed.ok) return;
    const { event } = parsed;
    const raw = event.raw;

    if (raw.type === "control_request") {
      handleClaudeControlRequest(this.controlPort, () => this.turn, raw);
      return;
    }
    if (raw.type === "keep_alive") return;
    if (raw.type === "control_response") {
      this.resolveControlResponse(raw);
      return;
    }
    if (raw.type === "control_cancel_request") return;

    if (event.sessionId && event.sessionId !== this.claudeSessionId) {
      this.claudeSessionId = event.sessionId;
      this.options.onClaudeSessionId?.(event.sessionId);
    }

    // Fungu: kuota langganan dari `rate_limit_event` — dibaca di luar gating giliran agar event
    // tanpa giliran aktif tetap mengisi kuota terakhir; event tanpa jendela yang dikenali
    // tidak menghapus kuota sebelumnya (docs/fungu/kuota-claude.md).
    if (event.kind === "quota") {
      this.latestQuota = readClaudeQuota(raw, new Date().toISOString()) ?? this.latestQuota;
      this.quota.observe(raw);
      return;
    }

    // Typed-user echo (string content): the CLI confirms reading one steered stdin write.
    if (event.kind === "user_message") {
      this.cancelSteerGraceTimer();
      this.steer.consumeEcho();
      return;
    }
    // Subagent Claude memakai proses yang sama; baris bertanda `parent_tool_use_id` dipetakan
    // ke baris subagent sesi induk (docs/fungu/subagent-aktivitas-claude.md), bukan dibuang.
    // Baris anak bisa datang setelah `result` induk (subagent latar), jadi tracker tetap dipanggil
    // tanpa giliran aktif; transkrip anak memakai `entry.turn` yang disimpan saat spawn.
    if (event.parentToolId) {
      this.subagents.onChildEvent(this.streamPort, this.turn, event);
      return;
    }

    // Versi CLI lama mengirim laporan subagent sebagai baris INDUK `user` berbingkai
    // `[Subagent hand-back]`. Rutekan ke tracker dan jangan pernah tampilkan sebagai pesan user.
    const parentHandback = parentHandbackText(raw);
    if (parentHandback !== null) {
      this.subagents.onParentHandback(this.streamPort, this.turn, parentHandback);
      return;
    }
    // Daftar task background lengkap (docs/fungu/claude-subscription.md): setiap pesan mengganti himpunan
    // task proses ini; pesan ini tidak pernah masuk ke transkrip.
    if (raw.type === "system") {
      const change = this.backgroundTasks.apply(raw);
      if (change !== null) {
        this.emitBackgroundTaskChange(change);
        return;
      }
    }
    // Cadangan laporan (Claude 2.1.335): `system/task_notification` membawa `handback_report.text`
    // yang sama dengan tool_use `SubagentHandback` anak (docs/fungu/subagent-panel-claude.md).
    // Laporan ini juga bisa tiba setelah giliran induk selesai.
    if (raw.type === "system" && raw.subtype === "task_notification") {
      this.subagents.onTaskNotification(this.streamPort, this.turn, raw);
      return;
    }

    let turn = this.turn;
    if (!turn && this.steer.isModelOutputKind(event.kind)) {
      // Model output with no tracked turn: the CLI auto-started a turn for a steered write
      // (anchor it) or we lost the anchor — synthesize so the output is not dropped (§7).
      this.cancelSteerGraceTimer();
      turn = this.steer.anchorFromStream();
    }
    if (!turn) return;

    // Fungu: ukuran konteks = usage panggilan API utama TERAKHIR. `result.usage` menjumlahkan semua
    // panggilan dalam giliran, sehingga cache read terhitung berkali-kali (2.7M dari jendela 1M).
    // Baris subagent sudah keluar lebih awal di atas, jadi hanya panggilan model utama yang masuk.
    const callUsage = readClaudeAssistantCallUsage(raw);
    if (callUsage) turn.lastCallUsage = callUsage;

    const delta = readClaudeStreamDelta(raw);
    if (delta) handleClaudeDelta(this.streamPort, turn, delta.kind, delta.text);
    if (event.kind === "tool_use") handleClaudeToolUse(this.streamPort, turn, event);
    if (event.kind === "tool_result") handleClaudeToolResult(this.streamPort, turn, event);

    const result = readClaudeTurnResult(raw);
    if (result) this.finishTurn(turn, result, this.stopRequested);
  }

  /** Shared turn bookkeeping for CLI auto-started turns (admitPrompt keeps its own path). */
  private createTrackedTurn(userMessageId: MessageId | null): ActiveTurn {
    const turnId = createTurnId();
    const queryId = createQueryId();
    const traceContext: TraceContext = { ...this.options.traceContext, turnId, queryId };
    this.turnNumber += 1;
    this.stopRequested = false;
    // Fakta kuota hanya berlaku untuk satu giliran (docs/fungu/claude-quota-continue.md).
    this.quota.reset();

    let resolveTurn!: (result: TurnResult) => void;
    let rejectTurn!: (error: unknown) => void;
    const completion = new Promise<TurnResult>((resolve, reject) => {
      resolveTurn = resolve;
      rejectTurn = reject;
    });
    const turn: ActiveTurn = {
      turnId,
      queryId,
      userMessageId: userMessageId ?? createMessageId(),
      assistantMessageId: createMessageId(),
      traceContext,
      text: "",
      segments: [],
      openText: null,
      openThinking: null,
      toolCallCount: 0,
      startedAt: Date.now(),
      userMessagePersisted: false,
      resolve: resolveTurn,
      reject: rejectTurn,
    };
    this.turn = turn;
    this.lastTurn = turn;
    this.turnDone = completion.then(
      () => undefined,
      () => undefined,
    );
    return turn;
  }

  // ── turn end ───────────────────────────────────────────────────────────

  private finishTurn(turn: ActiveTurn, result: ClaudeTurnResult | null, cancelled: boolean): void {
    if (this.turn !== turn) return;
    const steersBeforeEnd = this.steer.writesBeforeEnd;
    this.turn = null;
    this.stopRequested = false;
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    // Izin yang belum dijawab harus di-settle sebelum event akhir turn: handle cancel
    // mengirim PermissionDenied agar projection menghapus pendingInteractions (dialog izin
    // tidak boleh bertahan setelah turn berakhir). Urutan event dipertahankan oleh eventQueue.
    for (const cancel of this.pendingInteractions) cancel();
    this.pendingInteractions.clear();
    this.pendingApprovals.clear();
    // Steers the CLI has not delivered yet either merge into this turn (no follow-up stream)
    // or start the next one almost immediately; the grace timer separates the two (§7).
    this.armSteerGraceTimer(steersBeforeEnd);
    this.updateQuiesce();

    closeClaudeSegments(this.streamPort, turn);
    // Baris subagent yang masih berjalan harus ditutup sebelum TurnComplete: hentikan pengguna =
    // cancelled, akhir tak wajar = failed (tidak ada spinner yang tertinggal di sidebar).
    this.subagents.closeRunning(this.streamPort, turn, cancelled ? "cancelled" : "failed");

    const errorText = !cancelled && result && !result.success ? (result.error ?? result.subtype) : null;
    if (errorText !== null) {
      const classified = classifyClaudeChatError(errorText, this.quota.errorContext());
      this.emit(turn, SessionEventType.TurnError, {
        error: {
          type: "fungu.claude.error",
          code: classified.code,
          message: classified.message,
          retryable:
            classified.code !== "fungu.claude.cliNotFound" &&
            classified.code !== CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE,
        },
        turnPhase: "claude_result",
        ...(turn.inputId ? { inputId: turn.inputId } : {}),
      });
    }
    // Fungu: pakai usage panggilan terakhir bila ada; `result.usage` hanya cadangan (jumlah semua
    // panggilan giliran, membengkak pada giliran dengan banyak tool).
    const usage = result ? (turn.lastCallUsage ?? result.usage) : undefined;
    // Fungu: `input_tokens` dari CLI hanya input yang tidak di-cache. Meter konteks
    // v4 memperlakukan `inputTokens` sebagai seluruh jendela input (seperti usage Anthropic di
    // AI SDK v6), jadi cache read/write dilipat ke input di sini agar angka indikator token
    // Claude tidak jatuh ke hitungan kecil (docs/fungu/indikator-konteks-claude.md).
    const contextInputTokens = usage
      ? usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
      : 0;
    this.emit(turn, SessionEventType.ModelComplete, {
      content: turn.text,
      stopReason: result?.stopReason ?? (cancelled ? "cancelled" : "end_turn"),
      // Fungu: kirim kuota terakhir bersama penutup giliran agar proyeksi v4 memutakhirkan
      // snapshot.usage.claudeQuota lewat jalur event yang sudah ada (docs/fungu/kuota-claude.md).
      ...(this.latestQuota ? { claudeQuota: this.latestQuota } : {}),
      // Fungu: tanpa contextWindow, proyeksi v4 tidak membentuk snapshot.usage.contextWindow
      // dan indikator token di composer hilang untuk sesi Claude
      // (docs/fungu/indikator-konteks-claude.md).
      ...(result?.contextWindow ? { contextWindow: result.contextWindow } : {}),
      usage: {
        inputTokens: contextInputTokens,
        outputTokens: usage?.outputTokens ?? 0,
        totalTokens: contextInputTokens + (usage?.outputTokens ?? 0),
        cacheReadTokens: usage?.cacheReadTokens ?? 0,
        cacheWriteTokens: usage?.cacheWriteTokens ?? 0,
      },
    });
    const response = errorText ?? turn.text;
    this.emit(turn, SessionEventType.TurnComplete, {
      response,
      tokenCount: contextInputTokens + (usage?.outputTokens ?? 0),
      toolCallCount: turn.toolCallCount,
      duration: Date.now() - turn.startedAt,
      inputId: turn.inputId,
      resultType: cancelled ? "cancelled" : errorText !== null ? "error_during_execution" : "success",
    });
    this.persist(
      () => saveClaudeAssistantRow(this.transcript, turn, result?.costUsd ?? null),
      "assistant message",
    );

    void this.eventQueue
      .then(() => this.buildTurnResult(turn, response))
      .then(turn.resolve, turn.reject);
  }

  private async buildTurnResult(turn: ActiveTurn, response: string): Promise<TurnResult> {
    return {
      response,
      turnId: turn.turnId,
      traceId: turn.traceContext.traceId,
      events: [],
      projection: await this.options.readProjection(),
    };
  }

  private kill(): void {
    if (this.killed || this.exited) return;
    this.killed = true;
    killClaudeProcessTree(this.child);
  }

  private onExit(error: string | null): void {
    if (this.exited) return;
    this.exited = true;
    this.releaseStop();
    // Pending mode switch / title request can never be acked now; settle so callers respawn
    // instead of waiting.
    for (const settle of this.pendingControlResponses.values()) settle(null);
    this.pendingControlResponses.clear();
    this.cancelSteerGraceTimer();
    this.steer.clear();
    this.updateQuiesce();
    const turn = this.turn;
    const cancelled = this.killed && this.stopRequested;
    if (turn) {
      this.finishTurn(
        turn,
        cancelled
          ? null
          : {
              success: false,
              subtype: "error_during_execution",
              stopReason: null,
              error: error ?? "Claude process stopped",
              costUsd: null,
              usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
              contextWindow: null,
            },
        cancelled,
      );
    }
    // Proses mati = tidak ada baris anak lagi. Tutup sisa transkrip anak (termasuk yang menunggu
    // laporan setelah `result` induk) supaya baris subagent tidak menggantung.
    this.subagents.closeAllOnExit(
      cancelled ? "cancelled" : "failed",
      error ?? "Claude process stopped",
    );
    // Proses sudah keluar: task background yang tersisa tidak lagi berjalan. Laporkan dibatalkan
    // lewat antrean event yang sama (urutan di belakang event giliran/subagent di atas).
    this.emitBackgroundTaskChange({ started: [], ended: this.backgroundTasks.clear() }, "cancelled");
    this.options.logger?.info("Claude chat process exited", {
      module: LOG_MODULE,
      sessionId: this.options.sessionId,
      killed: this.killed,
      failed: error !== null,
    });
  }
}
