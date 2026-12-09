/**
 * Maps ACP `session/update` notifications of `opencode acp` to SessionEvents: message/thought
 * chunks become text/reasoning segments, tool calls become `ToolCall*` events. Pure mapping on
 * top of the port; the session owns the process and the event queue.
 *
 * opencode announces a tool (`tool_call`) before its input is known (`rawInput` is empty) and
 * fills the input with the first `tool_call_update` (v2.4.3: lowercase `name`, relative
 * `rawInput.path`). `ToolCallScheduled`/`Started` are therefore deferred until that update (or a
 * permission request / the result) so the row shows the real command or path from the start.
 */
import { SessionEventType, createPartId, createToolCallId } from "@zcode/contracts";
import {
  appendSegmentDelta,
  closeSegments,
  finishExternalTool,
  startExternalTool,
} from "../external-engine/index.js";
import {
  isReadOnlyOpencodeTool,
  normalizeOpencodeTool,
  readDiff,
  readLocations,
  readRawInput,
  readToolResultText,
  type AcpToolInfo,
} from "./opencodeTools.js";
import type { OpencodeActiveTurn, OpencodeToolRecord } from "./opencodeTurn.js";

export interface OpencodeStreamPort {
  readonly workingDirectory: string;
  /** toolCallId -> record; the session clears it at the end of each turn. */
  readonly tools: Map<string, OpencodeToolRecord>;
  emit(turn: OpencodeActiveTurn, type: SessionEventType, payload: unknown): void;
  persist(task: () => Promise<void>, what: string): void;
  /** Judul dari `session_info_update` (non-kosong); controller memastikan hanya sekali per sesi. */
  onSessionTitle?(title: string): void;
  /** Persists one tool part row (no-op without a session store). */
  saveToolPart(
    turn: OpencodeActiveTurn,
    key: string,
    status: "pending" | "completed" | "error",
    output?: string,
  ): Promise<void>;
}

const emitter = (port: OpencodeStreamPort) => (
  turn: OpencodeActiveTurn,
  type: SessionEventType,
  payload: unknown,
): void => port.emit(turn, type, payload);

/** Ends the open text / reasoning parts so content after a tool call gets its own row. */
export function closeOpencodeSegments(port: OpencodeStreamPort, turn: OpencodeActiveTurn): void {
  closeSegments(emitter(port), turn);
}

/**
 * Judul placeholder yang dibuat opencode saat sesi baru (`New session - <ISO>`); bukan judul
 * yang ditampilkan sebagai nama sesi yang bermakna. Controller hanya meneruskan judul pertama
 * sekali per sesi, jadi placeholder harus dilewati supaya judul asli tidak terkunci
 * (docs/fungu/session-title-ai.md).
 */
export function isOpencodePlaceholderTitle(title: string): boolean {
  return /^new session\s*[-–]\s*\d{4}-\d{2}-\d{2}T/i.test(title.trim());
}

/**
 * `session_info_update` membawa judul yang dibuat opencode (docs/fungu/opencode-subscription.md §3).
 * Dipanggil dari `onNotification` sebelum cek giliran: judul bisa tiba setelah prompt selesai.
 * Replay `session/load` tidak sampai ke sini (session membuang update saat `replaying`).
 */
export function handleSessionInfoUpdate(port: OpencodeStreamPort, update: Record<string, unknown>): void {
  if (update.sessionUpdate !== "session_info_update") return;
  if (typeof update.title !== "string") return;
  const title = update.title.trim();
  if (title === "" || isOpencodePlaceholderTitle(title)) return;
  port.onSessionTitle?.(title);
}

/** `true` once opencode has reported the tool's real input (path/command/pattern/diff). */
export function hasToolInput(record: OpencodeToolRecord): boolean {
  return Object.keys(record.rawInput).length > 0 || record.locations.length > 0;
}

/**
 * Creates or updates the record of one tool call from whatever the latest message knows. The
 * normalized tool name/input are recomputed until the tool is announced to the UI.
 */
export function mergeToolInfo(
  port: OpencodeStreamPort,
  turn: OpencodeActiveTurn,
  toolCallId: string,
  info: AcpToolInfo,
): { key: string; record: OpencodeToolRecord } {
  const key = String(createToolCallId(toolCallId));
  let record = port.tools.get(key);
  if (!record) {
    // A tool call closes the open text/reasoning part, like a `tool_use` block does for Claude.
    closeOpencodeSegments(port, turn);
    record = {
      partId: createPartId(),
      startedAt: Date.now(),
      tool: "tool",
      input: {},
      name: undefined,
      kind: undefined,
      title: undefined,
      rawInput: {},
      locations: [],
      emitted: false,
      finished: false,
    };
    port.tools.set(key, record);
  }
  if (!record.emitted) {
    record.name = info.name ?? record.name;
    record.kind = info.kind ?? record.kind;
    record.title = info.title ?? record.title;
    if (info.rawInput && Object.keys(info.rawInput).length > 0) {
      record.rawInput = { ...record.rawInput, ...info.rawInput };
    }
    if (info.locations && info.locations.length > 0) record.locations = [...info.locations];
    const normalized = normalizeOpencodeTool(
      {
        ...(record.name !== undefined ? { name: record.name } : {}),
        ...(record.kind !== undefined ? { kind: record.kind } : {}),
        ...(record.title !== undefined ? { title: record.title } : {}),
        rawInput: record.rawInput,
        locations: record.locations,
        diff: info.diff ?? null,
      },
      port.workingDirectory,
    );
    record.tool = normalized.tool;
    record.input = normalized.input;
  }
  return { key, record };
}

/** Announces the tool to the UI once (Scheduled + Started) and stores its pending row. */
export function ensureToolStarted(
  port: OpencodeStreamPort,
  turn: OpencodeActiveTurn,
  key: string,
  record: OpencodeToolRecord,
): void {
  // Siklus hidup tool bersama (Scheduled/Started sekali, baris pending) ada di helper external-engine.
  startExternalTool(port, turn, key, record, isReadOnlyOpencodeTool(record.tool));
}

function finishTool(
  port: OpencodeStreamPort,
  turn: OpencodeActiveTurn,
  key: string,
  record: OpencodeToolRecord,
  success: boolean,
  text: string,
): void {
  // Teks default kegagalan tetap milik opencode; helper memakai `body` apa adanya.
  const body = success ? text : text || "Tool failed";
  finishExternalTool(port, turn, key, record, success, body);
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

function infoFromUpdate(update: Record<string, unknown>): AcpToolInfo {
  return {
    ...(typeof update.name === "string" ? { name: update.name } : {}),
    ...(typeof update.kind === "string" ? { kind: update.kind } : {}),
    ...(typeof update.title === "string" ? { title: update.title } : {}),
    rawInput: readRawInput(update.rawInput),
    locations: readLocations(update.locations),
    diff: readDiff(update.content),
  };
}

/**
 * Handles one `session/update` of the running turn. Unknown update kinds are ignored.
 */
export function handleAcpUpdate(
  port: OpencodeStreamPort,
  turn: OpencodeActiveTurn,
  update: Record<string, unknown>,
): void {
  switch (update.sessionUpdate) {
    case "agent_message_chunk":
    case "agent_thought_chunk": {
      const content = asRecord(update.content);
      if (content.type !== "text" || typeof content.text !== "string") return;
      appendSegmentDelta(
        emitter(port),
        turn,
        update.sessionUpdate === "agent_message_chunk" ? "text" : "thinking",
        content.text,
      );
      return;
    }
    case "tool_call": {
      if (typeof update.toolCallId !== "string") return;
      // Only registers the record: the input is still empty, the start is deferred.
      const { key, record } = mergeToolInfo(port, turn, update.toolCallId, infoFromUpdate(update));
      if (hasToolInput(record)) ensureToolStarted(port, turn, key, record);
      return;
    }
    case "tool_call_update": {
      if (typeof update.toolCallId !== "string") return;
      const { key, record } = mergeToolInfo(port, turn, update.toolCallId, infoFromUpdate(update));
      const isFinal = update.status === "completed" || update.status === "failed";
      // Defer the announcement until the real input (path/command) is known; a final update
      // must announce anyway so its result always has a row.
      if (isFinal || hasToolInput(record)) ensureToolStarted(port, turn, key, record);
      if (isFinal) {
        finishTool(
          port,
          turn,
          key,
          record,
          update.status === "completed",
          readToolResultText(update.content, update.rawOutput),
        );
      }
      return;
    }
    default:
      // user_message_chunk (replay), usage_update, available_commands_update, plan, ...
      return;
  }
}
