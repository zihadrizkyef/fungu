/**
 * Siklus hidup satu tool untuk mesin luar (Fungu, docs/fungu/mesin-luar-agnostik.md, "Siklus hidup
 * tool bersama"). Memancarkan `ToolCallScheduled`/`Started` sekali, lalu `ToolCallResult` sekali,
 * dan menyimpan baris tool part. Payload disalin dari opencode (`ensureToolStarted`/`finishTool`).
 * Hook khusus mesin (subagent, normalisasi nama, kapan tool siap) tetap di adapter.
 */
import { SessionEventType, createToolCallId, type PartId } from "@zcode/contracts";

/** Bagian record tool yang dibutuhkan helper; record milik engine boleh menambah field. */
export interface ExternalToolRecord {
  partId: PartId;
  startedAt: number;
  /** Nama tool Fungu (Read, Bash, Edit, ...). */
  tool: string;
  /** Diteruskan apa adanya ke payload `ToolCallScheduled`; engine boleh menyimpan bentuk apa pun. */
  input: unknown;
  /** Scheduled/Started sudah dipancarkan. */
  emitted?: boolean;
  /** ToolCallResult sudah dipancarkan. */
  finished?: boolean;
}

export interface ExternalToolPort<T> {
  emit(turn: T, type: SessionEventType, payload: unknown): void;
  persist(task: () => Promise<void>, what: string): void;
  saveToolPart(turn: T, key: string, status: "pending" | "completed" | "error", output?: string): Promise<void>;
}

/** Scheduled + Started sekali per tool, lalu baris pending disimpan. No-op bila `emitted`. */
export function startExternalTool<T extends { assistantMessageId: unknown; toolCallCount: number }>(
  port: ExternalToolPort<T>,
  turn: T,
  key: string,
  record: ExternalToolRecord,
  readOnly: boolean,
): void {
  if (record.emitted) return;
  record.emitted = true;
  const toolCallId = createToolCallId(key);
  turn.toolCallCount += 1;
  port.emit(turn, SessionEventType.ToolCallScheduled, {
    toolCallId,
    toolName: record.tool,
    assistantMessageId: turn.assistantMessageId,
    input: record.input,
    schedule: { parallelGroups: [[toolCallId]], executionOrder: [toolCallId] },
  });
  port.emit(turn, SessionEventType.ToolCallStarted, {
    toolCallId,
    toolName: record.tool,
    startedAt: new Date(record.startedAt),
    readOnly,
  });
  port.persist(() => port.saveToolPart(turn, key, "pending"), "tool part");
}

/**
 * ToolCallResult sekali per tool (error.message = 500 karakter pertama bila gagal), lalu baris
 * disimpan. No-op bila `finished`. Teks default kegagalan tetap milik adapter: `content` dipakai apa adanya.
 */
export function finishExternalTool<T>(
  port: ExternalToolPort<T>,
  turn: T,
  key: string,
  record: ExternalToolRecord,
  success: boolean,
  content: string,
): void {
  if (record.finished) return;
  record.finished = true;
  port.emit(turn, SessionEventType.ToolCallResult, {
    toolCallId: createToolCallId(key),
    result: {
      success,
      content,
      ...(success ? {} : { error: { type: "tool_error", message: content.slice(0, 500) } }),
    },
    duration: Math.max(0, Date.now() - record.startedAt),
  });
  port.persist(() => port.saveToolPart(turn, key, success ? "completed" : "error", content), "tool result");
}
