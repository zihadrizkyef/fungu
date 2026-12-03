/**
 * Maps `claude -p` stream-json lines to SessionEvents (deltas, tool calls, tool results).
 * Pure mapping on top of the port; the session owns the process and the event queue.
 */
import { type ClaudeEvent } from "@zcode/shared/claude-cli";
import { SessionEventType, createPartId, createToolCallId } from "@zcode/contracts";
import { appendSegmentDelta, closeSegments } from "../external-engine/index.js";
import { READ_ONLY_TOOLS } from "./claudeChatToolSets.js";
import type { ActiveTurn, ClaudeToolRecord } from "./claudeChatTurn.js";
import type { ClaudeSubagentTracker } from "./claudeChatSubagent.js";

export interface ClaudeStreamPort {
  emit(turn: ActiveTurn, type: SessionEventType, payload: unknown): void;
  persist(task: () => Promise<void>, what: string): void;
  /** Subagent lifecycle/activity mapped from `parent_tool_use_id` lines. */
  readonly subagents: ClaudeSubagentTracker;
  /** tool_use_id → record, shared with the turn store for cold resume. */
  readonly tools: Map<string, ClaudeToolRecord>;
  /** Persists one tool part row (no-op without a session store). */
  saveToolPart(
    turn: ActiveTurn,
    key: string,
    status: "pending" | "completed" | "error",
    output?: string,
  ): Promise<void>;
}

export function handleClaudeDelta(
  port: ClaudeStreamPort,
  turn: ActiveTurn,
  kind: "text" | "thinking",
  text: string,
): void {
  appendSegmentDelta((t, type, payload) => port.emit(t, type, payload), turn, kind, text);
}

/** Ends the open text / reasoning parts so content after a tool call gets its own row. */
export function closeClaudeSegments(port: ClaudeStreamPort, turn: ActiveTurn): void {
  closeSegments((t, type, payload) => port.emit(t, type, payload), turn);
}

function contentBlocks(raw: Record<string, unknown>): Array<Record<string, unknown>> {
  const message = raw.message;
  if (typeof message !== "object" || message === null) return [];
  const content = (message as { content?: unknown }).content;
  if (!Array.isArray(content)) return [];
  return content.filter(
    (block): block is Record<string, unknown> => typeof block === "object" && block !== null,
  );
}

export function handleClaudeToolUse(port: ClaudeStreamPort, turn: ActiveTurn, event: ClaudeEvent): void {
  for (const block of contentBlocks(event.raw)) {
    if (block.type !== "tool_use") continue;
    const toolCallId = createToolCallId(typeof block.id === "string" ? block.id : undefined);
    const key = String(toolCallId);
    if (port.tools.has(key)) continue;
    closeClaudeSegments(port, turn);
    const tool = typeof block.name === "string" ? block.name : "tool";
    const input = typeof block.input === "object" && block.input !== null ? block.input : {};
    const startedAt = Date.now();
    port.tools.set(key, { partId: createPartId(), startedAt, tool, input });
    turn.toolCallCount += 1;
    // Subagent (`Task`/`Agent`) → SubagentSpawned sebelum tool row: baris subagent dipasangkan
    // lewat parentToolCallId, bukan urutan (docs/fungu/subagent-aktivitas-claude.md).
    port.subagents.onToolUse(port, turn, block);
    port.emit(turn, SessionEventType.ToolCallScheduled, {
      toolCallId,
      toolName: tool,
      assistantMessageId: turn.assistantMessageId,
      input,
      schedule: { parallelGroups: [[toolCallId]], executionOrder: [toolCallId] },
    });
    port.emit(turn, SessionEventType.ToolCallStarted, {
      toolCallId,
      toolName: tool,
      startedAt: new Date(startedAt),
      readOnly: READ_ONLY_TOOLS.has(tool),
    });
    port.persist(() => port.saveToolPart(turn, key, "pending"), "tool part");
  }
}

export function handleClaudeToolResult(
  port: ClaudeStreamPort,
  turn: ActiveTurn,
  event: ClaudeEvent,
): void {
  for (const block of contentBlocks(event.raw)) {
    if (block.type !== "tool_result") continue;
    const id = typeof block.tool_use_id === "string" ? block.tool_use_id : "";
    const toolCallId = createToolCallId(id);
    const key = String(toolCallId);
    const record = port.tools.get(key);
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
    port.emit(turn, SessionEventType.ToolCallResult, {
      toolCallId,
      result: {
        success,
        content: text,
        ...(success ? {} : { error: { type: "tool_error", message: text.slice(0, 500) } }),
      },
      duration: Math.max(0, Date.now() - record.startedAt),
    });
    port.persist(
      () => port.saveToolPart(turn, key, success ? "completed" : "error", text),
      "tool result",
    );
    port.subagents.onToolResult(port, turn, key, record.tool, success, text);
  }
}
