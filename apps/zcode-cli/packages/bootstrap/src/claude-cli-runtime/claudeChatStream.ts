/**
 * Maps `claude -p` stream-json lines to SessionEvents (deltas, tool calls, tool results).
 * Pure mapping on top of the port; the session owns the process and the event queue.
 */
import { type ClaudeEvent } from "@zcode/shared/claude-cli";
import { SessionEventType, createPartId, createToolCallId } from "@zcode/contracts";
import {
  appendSegmentDelta,
  closeSegments,
  finishExternalTool,
  startExternalTool,
} from "../external-engine/index.js";
import { READ_ONLY_TOOLS } from "./claudeChatToolSets.js";
import type { ActiveTurn, ClaudeToolRecord } from "./claudeChatTurn.js";
import type { ClaudeSubagentTracker } from "./claudeChatSubagent.js";

export interface ClaudeStreamPort {
  emit(turn: ActiveTurn, type: SessionEventType, payload: unknown): void;
  /** Menjalankan tugas async di antrean event sesi induk (urutan tetap sama dengan emit). */
  enqueue(task: () => Promise<void>): void;
  /** Append langsung tanpa antre; hanya boleh dipanggil dari dalam `enqueue`. */
  appendNow(turn: ActiveTurn, type: SessionEventType, payload: unknown): Promise<void>;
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
    // Map tool memakai id mentah dari Claude (callID), sedangkan helper lifecycle yang
    // menambahkan awalan `tool_`. Menormalkan di sini membuat awalan dobel
    // (`tool_tool_toolu_…`) sehingga parentToolCallId milik subagent tidak lagi cocok dengan
    // id baris tool Agent (bug ditemukan saat uji jendela task Z).
    const key =
      typeof block.id === "string" && block.id.trim() !== ""
        ? block.id
        : String(createToolCallId());
    if (port.tools.has(key)) continue;
    closeClaudeSegments(port, turn);
    const tool = typeof block.name === "string" ? block.name : "tool";
    const input = typeof block.input === "object" && block.input !== null ? block.input : {};
    const startedAt = Date.now();
    const record: ClaudeToolRecord = { partId: createPartId(), startedAt, tool, input };
    port.tools.set(key, record);
    // Subagent (`Task`/`Agent`) → SubagentSpawned sebelum tool row: baris subagent dipasangkan
    // lewat parentToolCallId, bukan urutan (docs/fungu/subagent-aktivitas-claude.md). Hook ini
    // tidak membaca `turn.toolCallCount`, jadi kenaikannya boleh pindah ke dalam helper.
    port.subagents.onToolUse(port, turn, block);
    // Scheduled + Started + baris pending lewat helper bersama (docs/fungu/mesin-luar-agnostik.md).
    startExternalTool(port, turn, key, record, READ_ONLY_TOOLS.has(tool));
  }
}

export function handleClaudeToolResult(
  port: ClaudeStreamPort,
  turn: ActiveTurn,
  event: ClaudeEvent,
): void {
  for (const block of contentBlocks(event.raw)) {
    if (block.type !== "tool_result") continue;
    const key = typeof block.tool_use_id === "string" ? block.tool_use_id : "";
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
    // ToolCallResult + baris completed/error lewat helper; hasil kedua untuk tool yang sama diabaikan
    // helper (`finished`), sedangkan `onToolResult` tetap idempoten lewat `running.delete`.
    finishExternalTool(port, turn, key, record, success, text);
    // Tracker menyimpan agentId dalam bentuk id ternormalisasi (`tool_…`), sama dengan
    // ToolCallScheduled; map tool di atas memakai id mentah, jadi normalkan di sini.
    port.subagents.onToolResult(port, turn, String(createToolCallId(key)), record.tool, success, text);
  }
}
