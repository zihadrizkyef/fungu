/**
 * Satu "giliran" sesi anak untuk subagent mesin luar (Fungu, docs/fungu/subagent-panel-claude.md).
 *
 * Kelas ini tidak tahu apa pun tentang Claude atau opencode: mesin hanya menyerahkan handle
 * `openChildSession` (async, record sesi anak dibuat host) lalu memanggil method di bawah sesuai
 * stream-nya. Semua event dan penyimpanan diantrikan dalam satu rantai promise per transkrip,
 * dimulai dari janji handle, sehingga event anak tidak pernah mendahului record sesi anak.
 * Jangan pakai timer: urutan harus berasal dari rantai janji, bukan penundaan.
 */
import {
  SessionEventType,
  createMessageId,
  createPartId,
  createQueryId,
  createSessionEvent,
  createToolCallId,
  createTurnId,
  type Logger,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import { finishExternalTool, startExternalTool } from "./toolLifecycle.js";
import type { ExternalToolPort, ExternalToolRecord } from "./toolLifecycle.js";
import { appendSegmentDelta, closeSegments } from "./streamSegments.js";
import {
  saveExternalAssistantMessage,
  saveExternalToolPart,
  saveExternalUserMessage,
} from "./transcript.js";
import type { ExternalActiveTurn } from "./turn.js";
import type { ExternalChildSessionHandle } from "./contract.js";

export interface ExternalChildTranscriptOptions {
  /** Janji handle dari `openChildSession`; event menunggu janji ini. */
  handle: Promise<ExternalChildSessionHandle>;
  traceContext: TraceContext;
  sessionStore?: SessionStorePort;
  workingDirectory: string;
  logger?: Logger;
  /**
   * Nama agen untuk baris transkrip (mis. "claude-cli"). Mesin mengisinya sendiri supaya modul
   * bersama ini tidak mengimpor konstanta milik satu mesin.
   */
  agentName: string;
}

const LOG_MODULE = "bootstrap.external_engine.child_transcript";

export class ExternalChildTranscript {
  /** Giliran anak; mesin boleh memberinya ke helper bersama (appendSegmentDelta, startExternalTool, …). */
  readonly turn: ExternalActiveTurn;

  private readonly options: ExternalChildTranscriptOptions;
  private readonly tools = new Map<string, ExternalToolRecord>();
  private handle: ExternalChildSessionHandle | undefined;
  private finished = false;
  /** Antrean tunggal: event dan persistensi berjalan berurutan setelah handle siap. */
  private queue: Promise<unknown>;

  constructor(options: ExternalChildTranscriptOptions) {
    this.options = options;
    this.turn = {
      turnId: createTurnId(),
      queryId: createQueryId(),
      userMessageId: createMessageId(),
      assistantMessageId: createMessageId(),
      traceContext: options.traceContext,
      text: "",
      segments: [],
      openText: null,
      openThinking: null,
      toolCallCount: 0,
      startedAt: Date.now(),
      // Sesi anak tidak punya pemanggil yang menunggu TurnResult; semua hasil tampil lewat event.
      resolve: () => undefined,
      reject: () => undefined,
    };
    // Rantai dimulai dari janji handle. Bila gagal, handle tetap undefined → semua emit no-op;
    // warn dicatat sekali di sini (bukan per event) supaya log tidak banjir.
    this.queue = options.handle.then(
      (handle) => {
        this.handle = handle;
      },
      (error: unknown) => {
        this.warn("External subagent child session failed to open", error);
      },
    );
  }

  /** sessionId anak; `undefined` sampai handle siap. */
  get sessionId(): SessionId | undefined {
    return this.handle?.sessionId;
  }

  /** TurnStarted + simpan pesan user. */
  start(prompt: string): void {
    if (this.finished) return;
    this.appendEvent(SessionEventType.TurnStarted, {
      input: prompt,
      queryId: this.turn.queryId,
      messageId: this.turn.userMessageId,
      turnNumber: 1,
      inputOrigin: "desktop",
      executionStartedAt: this.turn.startedAt,
    });
    this.persistAfterOpen(() => this.saveUserRow(prompt), "user message");
  }

  /** Delta per pesan/token untuk segmen teks atau thinking. */
  delta(kind: "text" | "thinking", text: string): void {
    if (this.finished || text === "") return;
    appendSegmentDelta(
      (_turn, type, payload) => this.emitEvent(type, payload),
      this.turn,
      kind,
      text,
    );
  }

  /** Tool mulai: tutup segmen terbuka, kirim Scheduled/Started, simpan baris pending. */
  toolStart(key: string, tool: string, input: unknown, readOnly: boolean): void {
    if (this.finished) return;
    closeSegments((_turn, type, payload) => this.emitEvent(type, payload), this.turn);
    let record = this.tools.get(key);
    if (!record) {
      record = { partId: createPartId(), startedAt: Date.now(), tool, input };
      this.tools.set(key, record);
    }
    startExternalTool(this.toolPort, this.turn, key, record, readOnly);
  }

  /** Tool selesai: kirim ToolCallResult dan simpan hasil. Key tak dikenal diabaikan. */
  toolFinish(key: string, success: boolean, content: string): void {
    if (this.finished) return;
    const record = this.tools.get(key);
    if (!record) return;
    finishExternalTool(this.toolPort, this.turn, key, record, success, content);
  }

  /** Akhir giliran; hanya berlaku sekali. Panggilan berikutnya diabaikan. */
  finish(status: "success" | "failed" | "cancelled", errorMessage?: string): void {
    if (this.finished) return;
    this.finished = true;
    closeSegments((_turn, type, payload) => this.appendEvent(type, payload), this.turn);
    if (status === "failed") {
      this.appendEvent(SessionEventType.TurnError, {
        error: {
          type: "fungu.external.subagent",
          code: "subagent_failed",
          message: errorMessage ?? "Subagent failed",
          retryable: false,
        },
        turnPhase: "external_subagent",
      });
    } else {
      this.appendEvent(SessionEventType.TurnComplete, {
        response: this.turn.text,
        tokenCount: 0,
        toolCallCount: this.turn.toolCallCount,
        duration: Date.now() - this.turn.startedAt,
        resultType: status === "success" ? "success" : "cancelled",
      });
    }
    // Persistensi penutup memakai jalur internal: `finished` sudah true agar method publik
    // sesudah finish diabaikan, tapi baris asisten masih harus tersimpan.
    this.enqueuePersist(() => this.saveAssistantRow(), "assistant message");
  }

  /** Emit satu event anak lewat antrean yang sama (no-op setelah finish atau bila handle gagal). */
  emitEvent(type: SessionEventType, payload: unknown): void {
    if (this.finished) return;
    this.appendEvent(type, payload);
  }

  /** Jalankan tugas persistensi setelah handle siap, di antrean yang sama; error di-log `warn`. */
  persistAfterOpen(task: () => Promise<void>, what: string): void {
    if (this.finished) return;
    this.enqueuePersist(task, what);
  }

  // ── internal ───────────────────────────────────────────────────────────

  private enqueuePersist(task: () => Promise<void>, what: string): void {
    this.queue = this.queue.then(task).catch((error: unknown) => {
      this.warn(`External subagent ${what} persistence failed`, error);
    });
  }

  private appendEvent(type: SessionEventType, payload: unknown): void {
    this.queue = this.queue
      .then(async () => {
        const handle = this.handle;
        if (!handle) return;
        const event = createSessionEvent(type, handle.sessionId, payload, {
          turnId: this.turn.turnId,
          traceId: this.turn.traceContext.traceId,
        });
        await handle.appendEvent(event, this.options.traceContext);
      })
      .catch((error: unknown) => {
        this.warn("External subagent event append failed", error, { sessionEventType: type });
      });
  }

  private readonly toolPort: ExternalToolPort<ExternalActiveTurn> = {
    emit: (_turn, type, payload) => this.appendEvent(type, payload),
    persist: (task, what) => this.persistAfterOpen(task, what),
    saveToolPart: (_turn, key, status, output) => this.saveToolRow(key, status, output),
  };

  private async saveUserRow(prompt: string): Promise<void> {
    const store = this.options.sessionStore;
    const sessionId = this.sessionId;
    if (!store || !sessionId) return;
    await saveExternalUserMessage(store, {
      agentName: this.options.agentName,
      sessionId,
      messageId: this.turn.userMessageId,
      createdAt: this.turn.startedAt,
      text: prompt,
      turnId: this.turn.turnId,
    });
  }

  private async saveAssistantRow(): Promise<void> {
    const store = this.options.sessionStore;
    const sessionId = this.sessionId;
    if (!store || !sessionId) return;
    // Sama dengan jalur Claude: giliran tanpa teks dan tanpa tool tidak perlu baris asisten.
    if (this.turn.segments.length === 0 && this.turn.toolCallCount === 0) return;
    await saveExternalAssistantMessage(store, {
      agentName: this.options.agentName,
      sessionId,
      messageId: this.turn.assistantMessageId,
      parentId: this.turn.userMessageId,
      workingDirectory: this.options.workingDirectory,
      createdAt: this.turn.startedAt,
      costUsd: null,
      segments: this.turn.segments,
      turnId: this.turn.turnId,
    });
  }

  private async saveToolRow(
    key: string,
    status: "pending" | "completed" | "error",
    output = "",
  ): Promise<void> {
    const store = this.options.sessionStore;
    const sessionId = this.sessionId;
    const record = this.tools.get(key);
    if (!store || !sessionId || !record) return;
    await saveExternalToolPart(store, {
      sessionId,
      messageId: this.turn.assistantMessageId,
      // Sama dengan id event (`startExternalTool`/`finishExternalTool` memakai
      // `createToolCallId(key)`); tanpa ini part tidak bisa dipasangkan saat cold resume.
      callId: String(createToolCallId(key)),
      record,
      status,
      output,
    });
  }

  private warn(message: string, error: unknown, context?: Record<string, unknown>): void {
    this.options.logger?.warn(message, {
      module: LOG_MODULE,
      error: error instanceof Error ? error.message : String(error),
      ...context,
    });
  }
}
