/**
 * Claude chat runtime (docs/claude-subscription.md): one long-lived `claude -p` stream-json
 * process per session. Ported and trimmed from the archived Fungu adapter
 * (branch arsip/fungu-2026-11-24, `claudeChatSession.ts`).
 *
 * It never reads tokens or login files and never calls the API itself. Every observable fact
 * goes through `appendEvent`, in stream order, so the v4 projection, session store, and the
 * permission dialog are reused as-is.
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  CLAUDE_CLI_PROVIDER_ID,
  CLAUDE_INTERACTION_PREFIX,
  ClaudeLineSplitter,
  buildClaudeChatArgs,
  classifyClaudeChatError,
  claudeControlErrorLine,
  claudeControlRequestLine,
  claudePermissionResponseLine,
  claudeUserMessageLine,
  parseClaudeLine,
  readClaudeStreamDelta,
  readClaudeTurnResult,
  sameClaudePermissionMode,
  sanitizeClaudeChatEnv,
  type ClaudeEvent,
  type ClaudeTurnResult,
} from "@zcode/shared/claude-cli";
import {
  SessionEventType,
  createMessageId,
  createPartId,
  createQueryId,
  createSessionEvent,
  createToolCallId,
  createTurnId,
  type MessageId,
  type QueryId,
  type SessionEvent,
  type ToolCallId,
  type TraceContext,
  type TurnId,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt, TurnResult } from "@zcode/core";
import type {
  ClaudeAdmitOptions,
  ClaudeChatRuntime,
  ClaudeChatSessionOptions,
  ClaudeInteractionAnswer,
} from "./contract.js";
import { registerClaudeInteraction, registerClaudeStop } from "./interactionBridge.js";
import {
  claudeAttachmentMetas,
  saveClaudeAssistantMessage,
  saveClaudeToolPart,
  saveClaudeUserMessage,
  type ClaudeAttachmentMeta,
  type TranscriptSegment,
  type TranscriptTool,
} from "./transcriptPersistence.js";

/** How long to wait for `result` after `interrupt` before killing the process tree. */
const STOP_GRACE_MS = 5_000;
/** How long to wait for a `set_permission_mode` ack before treating the switch as failed. */
const PERMISSION_SWITCH_TIMEOUT_MS = 5_000;
const STDERR_LIMIT = 2_000;
const LOG_MODULE = "bootstrap.claude_cli_runtime";

/** Read-only tools, used for `ToolCallStarted.readOnly`. */
const READ_ONLY_TOOLS = new Set(["Read", "Grep", "Glob", "WebFetch", "WebSearch", "LS"]);

/** Interrupt/allow option ids from the v4 permission dialog that mean "allow". */
const ALLOW_OPTION_IDS = new Set([
  "allow",
  "allowOnce",
  "allowAlways",
  "allowSession",
  "fullAccess",
]);

const liveProcesses = new Set<ChildProcess>();
let exitHookRegistered = false;

function killProcessTree(child: ChildProcess): void {
  const pid = child.pid;
  if (!pid || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/T", "/F", "/PID", String(pid)], { windowsHide: true, stdio: "ignore" });
    return;
  }
  try {
    child.kill("SIGTERM");
  } catch {
    // already exited
  }
}

/** One `exit` listener for all sessions so `claude` children never outlive zcode-cli. */
function trackProcess(child: ChildProcess): void {
  liveProcesses.add(child);
  child.once("close", () => liveProcesses.delete(child));
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once("exit", () => {
    for (const live of liveProcesses) killProcessTree(live);
  });
}

interface ActiveTurn {
  turnId: TurnId;
  inputId?: string;
  queryId: QueryId;
  userMessageId: MessageId;
  assistantMessageId: MessageId;
  traceContext: TraceContext;
  /** Full answer text across all segments (TurnComplete.response). */
  text: string;
  /** Text / reasoning parts in stream order; a tool call closes the open ones. */
  segments: Segment[];
  openText: Segment | null;
  openThinking: Segment | null;
  toolCallCount: number;
  startedAt: number;
  resolve: (result: TurnResult) => void;
  reject: (error: unknown) => void;
}

type Segment = TranscriptSegment;
type ToolRecord = TranscriptTool;

export class ClaudeChatSession implements ClaudeChatRuntime {
  private readonly child: ChildProcess;
  private readonly splitter = new ClaudeLineSplitter();
  private eventQueue: Promise<void> = Promise.resolve();
  private stderrTail = "";
  private claudeSessionId: string | null;
  private turn: ActiveTurn | null = null;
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
  private readonly tools = new Map<string, ToolRecord>();
  private readonly pendingInteractions = new Set<() => void>();
  /** Pending `set_permission_mode` acks keyed by request id. */
  private readonly pendingControlAcks = new Map<string, (ok: boolean) => void>();
  private readonly releaseStop: () => void;
  readonly exitedPromise: Promise<void>;

  constructor(private readonly options: ClaudeChatSessionOptions) {
    this.currentModel = options.model ?? null;
    this.currentEffort = options.effort ?? null;
    this.currentPermissionMode = options.permissionMode ?? null;
    this.claudeSessionId = options.resumeSessionId ?? null;
    this.child = spawn(
      options.command ?? "claude",
      buildClaudeChatArgs({
        resumeSessionId: options.resumeSessionId,
        model: options.model,
        effort: options.effort,
        permissionMode: options.permissionMode,
      }),
      {
        cwd: options.workingDirectory,
        env: sanitizeClaudeChatEnv(options.env ?? process.env),
        stdio: "pipe",
        windowsHide: true,
      },
    );
    trackProcess(this.child);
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
  }

  get alive(): boolean {
    return !this.exited && !this.killed;
  }

  /** Permission mode the CLI process currently runs with (`null` = CLI default = Manual). */
  get claudePermissionMode(): string | null {
    return this.currentPermissionMode;
  }

  get busy(): boolean {
    return this.turn !== null;
  }

  get idle(): Promise<void> {
    return this.turnDone;
  }

  admitPrompt(input: string, options: ClaudeAdmitOptions): PromptAdmissionReceipt {
    if (!this.alive) throw new Error("Claude process has stopped");
    if (this.turn) throw new Error("A Claude turn is still running");

    const turnId = createTurnId();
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
    const turn: ActiveTurn = {
      turnId,
      inputId: options.inputId,
      queryId,
      userMessageId: createMessageId(),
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
    this.persist(
      () => this.saveUserMessage(turn, input, attachmentMetas),
      "user message",
    );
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
   * Resolves a pending `set_permission_mode` ack from a `control_response` line. Acks for
   * fire-and-forget requests (`set_model`, `apply_flag_settings`) have no entry and are ignored.
   */
  private resolveControlAck(raw: Record<string, unknown>): void {
    const response =
      typeof raw.response === "object" && raw.response !== null
        ? (raw.response as Record<string, unknown>)
        : null;
    const requestId = typeof response?.request_id === "string" ? response.request_id : "";
    const settle = requestId !== "" ? this.pendingControlAcks.get(requestId) : undefined;
    if (!settle) return;
    this.pendingControlAcks.delete(requestId);
    settle(response?.subtype === "success");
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
      this.pendingControlAcks.delete(requestId);
      resolveAck(false);
    }, PERMISSION_SWITCH_TIMEOUT_MS);
    this.pendingControlAcks.set(requestId, (ok) => {
      clearTimeout(timer);
      this.pendingControlAcks.delete(requestId);
      resolveAck(ok);
    });
    this.write(
      claudeControlRequestLine(requestId, { subtype: "set_permission_mode", mode: targetMode }),
    );
    const ok = await acked;
    if (ok) this.currentPermissionMode = targetMode;
    return ok;
  }

  // ── events ─────────────────────────────────────────────────────────────

  /** Serializes appends so event sequence follows the Claude stream order. */
  private emit(turn: ActiveTurn, type: SessionEventType, payload: unknown): void {
    const event: SessionEvent = createSessionEvent(type, this.options.sessionId, payload, {
      turnId: turn.turnId,
      traceId: turn.traceContext.traceId,
    });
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

  private persist(task: () => Promise<void>, what: string): void {
    void task().catch((error: unknown) =>
      this.options.logger?.warn(`Claude ${what} persistence failed`, {
        module: LOG_MODULE,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  private handleLine(line: string): void {
    const parsed = parseClaudeLine(line);
    if (!parsed.ok) return;
    const { event } = parsed;
    const raw = event.raw;

    if (raw.type === "control_request") {
      this.handleControlRequest(raw);
      return;
    }
    if (raw.type === "keep_alive") return;
    if (raw.type === "control_response") {
      this.resolveControlAck(raw);
      return;
    }
    if (raw.type === "control_cancel_request") return;

    if (event.sessionId && event.sessionId !== this.claudeSessionId) {
      this.claudeSessionId = event.sessionId;
      this.options.onClaudeSessionId?.(event.sessionId);
    }

    const turn = this.turn;
    if (!turn) return;
    // Subagent output is not mapped yet; the parent tool row carries the final result.
    if (event.parentToolId) return;

    const delta = readClaudeStreamDelta(raw);
    if (delta) this.handleDelta(turn, delta.kind, delta.text);
    if (event.kind === "tool_use") this.handleToolUse(turn, event);
    if (event.kind === "tool_result") this.handleToolResult(turn, event);

    const result = readClaudeTurnResult(raw);
    if (result) this.finishTurn(turn, result, this.stopRequested);
  }

  private handleDelta(turn: ActiveTurn, kind: "text" | "thinking", text: string): void {
    if (text === "") return;
    const isText = kind === "text";
    if (isText) turn.text += text;
    let segment = isText ? turn.openText : turn.openThinking;
    if (!segment) {
      segment = { kind, partId: createPartId(), text: "" };
      turn.segments.push(segment);
      if (isText) turn.openText = segment;
      else turn.openThinking = segment;
      this.emit(turn, SessionEventType.ModelStreaming, {
        delta: "",
        done: false,
        kind: isText ? "text_start" : "reasoning_start",
        assistantMessageId: turn.assistantMessageId,
        partId: segment.partId,
      });
    }
    segment.text += text;
    this.emit(turn, SessionEventType.ModelStreaming, {
      delta: text,
      done: false,
      kind: isText ? "text_delta" : "reasoning_delta",
      assistantMessageId: turn.assistantMessageId,
      partId: segment.partId,
    });
  }

  /** Ends the open text / reasoning parts so content after a tool call gets its own row. */
  private closeSegments(turn: ActiveTurn): void {
    for (const segment of [turn.openThinking, turn.openText]) {
      if (!segment) continue;
      this.emit(turn, SessionEventType.ModelStreaming, {
        delta: "",
        done: true,
        kind: segment.kind === "text" ? "text_end" : "reasoning_end",
        assistantMessageId: turn.assistantMessageId,
        partId: segment.partId,
      });
    }
    turn.openText = null;
    turn.openThinking = null;
  }

  private contentBlocks(raw: Record<string, unknown>): Array<Record<string, unknown>> {
    const message = raw.message;
    if (typeof message !== "object" || message === null) return [];
    const content = (message as { content?: unknown }).content;
    if (!Array.isArray(content)) return [];
    return content.filter(
      (block): block is Record<string, unknown> => typeof block === "object" && block !== null,
    );
  }

  private handleToolUse(turn: ActiveTurn, event: ClaudeEvent): void {
    for (const block of this.contentBlocks(event.raw)) {
      if (block.type !== "tool_use") continue;
      const toolCallId = createToolCallId(typeof block.id === "string" ? block.id : undefined);
      const key = String(toolCallId);
      if (this.tools.has(key)) continue;
      this.closeSegments(turn);
      const tool = typeof block.name === "string" ? block.name : "tool";
      const input = typeof block.input === "object" && block.input !== null ? block.input : {};
      const startedAt = Date.now();
      this.tools.set(key, { partId: createPartId(), startedAt, tool, input });
      turn.toolCallCount += 1;
      this.emit(turn, SessionEventType.ToolCallScheduled, {
        toolCallId,
        toolName: tool,
        assistantMessageId: turn.assistantMessageId,
        input,
        schedule: { parallelGroups: [[toolCallId]], executionOrder: [toolCallId] },
      });
      this.emit(turn, SessionEventType.ToolCallStarted, {
        toolCallId,
        toolName: tool,
        startedAt: new Date(startedAt),
        readOnly: READ_ONLY_TOOLS.has(tool),
      });
      this.persist(() => this.saveToolPart(turn, key, "pending"), "tool part");
    }
  }

  private handleToolResult(turn: ActiveTurn, event: ClaudeEvent): void {
    for (const block of this.contentBlocks(event.raw)) {
      if (block.type !== "tool_result") continue;
      const id = typeof block.tool_use_id === "string" ? block.tool_use_id : "";
      const toolCallId = createToolCallId(id);
      const key = String(toolCallId);
      const record = this.tools.get(key);
      if (!record) continue;
      const success = block.is_error !== true;
      const content = block.content;
      const text =
        typeof content === "string"
          ? content
          : Array.isArray(content)
            ? content
                .map((c) =>
                  typeof c === "object" && c !== null && typeof (c as { text?: unknown }).text === "string"
                    ? (c as { text: string }).text
                    : "",
                )
                .join("\n")
            : JSON.stringify(content ?? "");
      this.emit(turn, SessionEventType.ToolCallResult, {
        toolCallId,
        result: {
          success,
          content: text,
          ...(success ? {} : { error: { type: "tool_error", message: text.slice(0, 500) } }),
        },
        duration: Math.max(0, Date.now() - record.startedAt),
      });
      this.persist(
        () => this.saveToolPart(turn, key, success ? "completed" : "error", text),
        "tool result",
      );
    }
  }

  // ── control requests (permissions) ─────────────────────────────────────

  private handleControlRequest(raw: Record<string, unknown>): void {
    const requestId = typeof raw.request_id === "string" ? raw.request_id : "";
    const request =
      typeof raw.request === "object" && raw.request !== null
        ? (raw.request as Record<string, unknown>)
        : null;
    if (requestId === "" || !request) return;
    const turn = this.turn;
    if (request.subtype !== "can_use_tool" || !turn) {
      // Always answer so the CLI never waits forever.
      this.write(
        claudeControlErrorLine(
          requestId,
          turn ? `Unsupported control request: ${String(request.subtype)}` : "No active turn",
        ),
      );
      return;
    }

    const toolName = typeof request.tool_name === "string" ? request.tool_name : "tool";
    const toolUseId = typeof request.tool_use_id === "string" ? request.tool_use_id : requestId;
    const toolCallId: ToolCallId = createToolCallId(toolUseId);
    const interactionId = `${CLAUDE_INTERACTION_PREFIX}${requestId}`;
    const input = request.input ?? {};
    const suggestions = Array.isArray(request.permission_suggestions)
      ? request.permission_suggestions
      : [];

    const release = registerClaudeInteraction(interactionId, (answer: ClaudeInteractionAnswer) => {
      release();
      this.pendingInteractions.delete(release);
      const allowed =
        answer.action === "accept" ||
        (answer.optionId !== undefined && ALLOW_OPTION_IDS.has(answer.optionId));
      const remember =
        (answer.optionId === "allowAlways" || answer.optionId === "allowSession") &&
        suggestions.length > 0;
      this.write(
        claudePermissionResponseLine(requestId, {
          behavior: allowed ? "allow" : "deny",
          ...(allowed ? { updatedInput: input } : {}),
          ...(remember ? { updatedPermissions: suggestions } : {}),
          ...(!allowed && answer.freeText ? { message: answer.freeText } : {}),
        }),
      );
      if (allowed) {
        this.emit(turn, SessionEventType.PermissionResolved, {
          requestId: interactionId,
          toolCallId,
          decision: "allow",
        });
      } else {
        this.emit(turn, SessionEventType.PermissionDenied, {
          toolCallId,
          toolName,
          reason: answer.freeText || "Denied by user",
        });
      }
    });
    this.pendingInteractions.add(release);
    this.emit(turn, SessionEventType.PermissionRequested, {
      requestId: interactionId,
      toolCallId,
      toolName,
      riskLevel: "medium",
      reason: typeof request.description === "string" ? request.description : toolName,
      input,
      fullAccessSupported: false,
    });
  }

  // ── turn end ───────────────────────────────────────────────────────────

  private finishTurn(turn: ActiveTurn, result: ClaudeTurnResult | null, cancelled: boolean): void {
    if (this.turn !== turn) return;
    this.turn = null;
    this.stopRequested = false;
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    for (const release of this.pendingInteractions) release();
    this.pendingInteractions.clear();

    this.closeSegments(turn);

    const errorText = !cancelled && result && !result.success ? (result.error ?? result.subtype) : null;
    if (errorText !== null) {
      const classified = classifyClaudeChatError(errorText);
      this.emit(turn, SessionEventType.TurnError, {
        error: {
          type: "fungu.claude.error",
          code: classified.code,
          message: classified.message,
          retryable: classified.code !== "fungu.claude.cliNotFound",
        },
        turnPhase: "claude_result",
        ...(turn.inputId ? { inputId: turn.inputId } : {}),
      });
    }
    const usage = result?.usage;
    this.emit(turn, SessionEventType.ModelComplete, {
      content: turn.text,
      stopReason: result?.stopReason ?? (cancelled ? "cancelled" : "end_turn"),
      usage: {
        inputTokens: usage?.inputTokens ?? 0,
        outputTokens: usage?.outputTokens ?? 0,
        totalTokens:
          (usage?.inputTokens ?? 0) +
          (usage?.outputTokens ?? 0) +
          (usage?.cacheReadTokens ?? 0) +
          (usage?.cacheWriteTokens ?? 0),
        cacheReadTokens: usage?.cacheReadTokens ?? 0,
        cacheWriteTokens: usage?.cacheWriteTokens ?? 0,
      },
    });
    const response = errorText ?? turn.text;
    this.emit(turn, SessionEventType.TurnComplete, {
      response,
      tokenCount: (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0),
      toolCallCount: turn.toolCallCount,
      duration: Date.now() - turn.startedAt,
      inputId: turn.inputId,
      resultType: cancelled ? "cancelled" : errorText !== null ? "error_during_execution" : "success",
    });
    this.persist(() => this.saveAssistantMessage(turn, result?.costUsd ?? null), "assistant message");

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
    killProcessTree(this.child);
  }

  private onExit(error: string | null): void {
    if (this.exited) return;
    this.exited = true;
    this.releaseStop();
    // Pending mode switch can never be acked now; settle so callers respawn instead of waiting.
    for (const settle of this.pendingControlAcks.values()) settle(false);
    this.pendingControlAcks.clear();
    const turn = this.turn;
    if (turn) {
      const cancelled = this.killed && this.stopRequested;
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
            },
        cancelled,
      );
    }
    this.options.logger?.info("Claude chat process exited", {
      module: LOG_MODULE,
      sessionId: this.options.sessionId,
      killed: this.killed,
      failed: error !== null,
    });
  }

  // ── persistence (cold resume transcript) ───────────────────────────────

  private async saveUserMessage(
    turn: ActiveTurn,
    text: string,
    attachments: readonly ClaudeAttachmentMeta[],
  ): Promise<void> {
    const store = this.options.sessionStore;
    if (!store) return;
    await saveClaudeUserMessage(store, {
      sessionId: this.options.sessionId,
      messageId: turn.userMessageId,
      createdAt: turn.startedAt,
      text,
      attachments,
    });
  }

  private async saveAssistantMessage(turn: ActiveTurn, costUsd: number | null): Promise<void> {
    const store = this.options.sessionStore;
    if (!store || (turn.segments.length === 0 && turn.toolCallCount === 0)) return;
    await saveClaudeAssistantMessage(store, {
      sessionId: this.options.sessionId,
      messageId: turn.assistantMessageId,
      parentId: turn.userMessageId,
      workingDirectory: this.options.workingDirectory,
      createdAt: turn.startedAt,
      costUsd,
      segments: turn.segments,
    });
  }

  private async saveToolPart(
    turn: ActiveTurn,
    key: string,
    status: "pending" | "completed" | "error",
    output = "",
  ): Promise<void> {
    const store = this.options.sessionStore;
    const record = this.tools.get(key);
    if (!store || !record) return;
    await saveClaudeToolPart(store, {
      sessionId: this.options.sessionId,
      messageId: turn.assistantMessageId,
      callId: key,
      record,
      status,
      output,
    });
  }
}
