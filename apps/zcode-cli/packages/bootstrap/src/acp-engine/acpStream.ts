/**
 * Generic ACP stream adapter (docs/fungu/mesin-luar-agnostik.md): maps ACP `session/update`
 * notifications to SessionEvents: message/thought chunks become text/reasoning segments, tool
 * calls become `ToolCall*` events. Pure mapping on top of the port; the per-engine session owns
 * the process and the event queue. Engine differences (tool-name source, tool mapping,
 * placeholder titles) arrive through the port hooks — never as provider branches in this module.
 *
 * An ACP agent may announce a tool (`tool_call`) before its input is known (`rawInput` is empty)
 * and fill the input with a later `tool_call_update`. `ToolCallScheduled`/`Started` are therefore
 * deferred until the input exists (or a permission request / the result) so the row shows the
 * real command or path from the start. A `tool_call_update` without `status` is safe: it only
 * merges info and never advances the lifecycle by assumption.
 */
import { SessionEventType, createPartId, createToolCallId } from "@zcode/contracts";
import {
  appendSegmentDelta,
  closeSegments,
  finishExternalTool,
  startExternalTool,
} from "../external-engine/index.js";
import type { AcpActiveTurn, AcpToolRecord } from "./acpTurn.js";
import { readToolResultText, type AcpToolInfo } from "./toolInfo.js";

/** Hasil pemetaan tool per engine: nama + input baris Fungu dan tingkat aksesnya. */
export interface AcpToolMapping {
  tool: string;
  input: Record<string, unknown>;
  readOnly: boolean;
}

/**
 * Hook stream per engine. Disuplai lewat `AcpEngineDescriptor.streamHooks` dan di-spread ke
 * setiap stream port: sesi induk dan (bila engine punya kanal anak) stream port subagent —
 * keduanya harus memakai hook dari descriptor yang sama.
 */
export interface AcpEngineStreamHooks {
  /** Per engine: baca identitas tool dari satu update mentah (sumber nama beda per mesin). */
  toolInfo(update: Record<string, unknown>): AcpToolInfo;
  /** Per engine: info tool terakumulasi → nama + input baris Fungu. */
  mapTool(info: AcpToolInfo, workingDirectory: string): AcpToolMapping;
  /** Per engine: `true` bila judul adalah placeholder otomatis sesi baru, bukan judul nyata. */
  isPlaceholderTitle?(title: string): boolean;
}

export interface AcpStreamPort extends AcpEngineStreamHooks {
  readonly workingDirectory: string;
  /** toolCallId -> record; the session clears it at the end of each turn. */
  readonly tools: Map<string, AcpToolRecord>;
  emit(turn: AcpActiveTurn, type: SessionEventType, payload: unknown): void;
  persist(task: () => Promise<void>, what: string): void;
  /** Judul dari `session_info_update` (non-kosong, bukan placeholder); controller memastikan hanya sekali per sesi. */
  onSessionTitle?(title: string): void;
  /** Persists one tool part row (no-op without a session store). */
  saveToolPart(
    turn: AcpActiveTurn,
    key: string,
    status: "pending" | "completed" | "error",
    output?: string,
  ): Promise<void>;
}

const emitter = (port: AcpStreamPort) => (
  turn: AcpActiveTurn,
  type: SessionEventType,
  payload: unknown,
): void => port.emit(turn, type, payload);

/** Ends the open text / reasoning parts so content after a tool call gets its own row. */
export function closeAcpSegments(port: AcpStreamPort, turn: AcpActiveTurn): void {
  closeSegments(emitter(port), turn);
}

/**
 * `session_info_update` membawa judul yang dibuat agen ACP. Dipanggil dari `onNotification`
 * sebelum cek giliran: judul bisa tiba setelah prompt selesai. Replay `session/load` tidak
 * sampai ke sini (sesi membuang update saat replay). Placeholder disaring lewat hook engine
 * supaya judul asli tidak terkunci oleh judul sementara (docs/fungu/session-title-ai.md).
 */
export function handleSessionInfoUpdate(port: AcpStreamPort, update: Record<string, unknown>): void {
  if (update.sessionUpdate !== "session_info_update") return;
  if (typeof update.title !== "string") return;
  const title = update.title.trim();
  if (title === "" || (port.isPlaceholderTitle?.(title) ?? false)) return;
  port.onSessionTitle?.(title);
}

/** `true` once the agent has reported the tool's real input (path/command/pattern/diff). */
function hasToolInput(record: AcpToolRecord): boolean {
  return Object.keys(record.rawInput).length > 0 || record.locations.length > 0;
}

/**
 * Creates or updates the record of one tool call from whatever the latest message knows. The
 * mapped tool name/input are recomputed until the tool is announced to the UI.
 */
export function mergeToolInfo(
  port: AcpStreamPort,
  turn: AcpActiveTurn,
  toolCallId: string,
  info: AcpToolInfo,
): { key: string; record: AcpToolRecord } {
  const key = String(createToolCallId(toolCallId));
  let record = port.tools.get(key);
  if (!record) {
    // A tool call closes the open text/reasoning part so content after it gets its own row.
    closeAcpSegments(port, turn);
    record = {
      partId: createPartId(),
      startedAt: Date.now(),
      tool: "tool",
      input: {},
      readOnly: false,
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
    const mapped = port.mapTool(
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
    record.tool = mapped.tool;
    record.input = mapped.input;
    record.readOnly = mapped.readOnly;
  }
  return { key, record };
}

/** Announces the tool to the UI once (Scheduled + Started) and stores its pending row. */
export function ensureToolStarted(
  port: AcpStreamPort,
  turn: AcpActiveTurn,
  key: string,
  record: AcpToolRecord,
): void {
  // Siklus hidup tool bersama (Scheduled/Started sekali, baris pending) ada di helper external-engine.
  startExternalTool(port, turn, key, record, record.readOnly);
}

function finishTool(
  port: AcpStreamPort,
  turn: AcpActiveTurn,
  key: string,
  record: AcpToolRecord,
  success: boolean,
  text: string,
): void {
  // Teks default kegagalan milik lapisan ACP generik; helper memakai `body` apa adanya.
  const body = success ? text : text || "Tool failed";
  finishExternalTool(port, turn, key, record, success, body);
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/**
 * Handles one `session/update` of the running turn. Unknown update kinds are ignored.
 */
export function handleAcpUpdate(
  port: AcpStreamPort,
  turn: AcpActiveTurn,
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
      // Only registers the record: the input may still be empty, the start is deferred.
      const { key, record } = mergeToolInfo(port, turn, update.toolCallId, port.toolInfo(update));
      if (hasToolInput(record)) ensureToolStarted(port, turn, key, record);
      return;
    }
    case "tool_call_update": {
      if (typeof update.toolCallId !== "string") return;
      const { key, record } = mergeToolInfo(port, turn, update.toolCallId, port.toolInfo(update));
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
