// ============================================================
// Satu proses `claude` yang hidup (docs/fungu/claude-sebagai-model.md, C2)
// ============================================================
//
// Membungkus satu `query()` SDK dalam mode input streaming. Satu pembaca (`pump`) memindahkan
// semua pesan SDK ke antrean; `next()` mengambilnya satu per satu. Antrean ini yang membuat
// proses bisa "diparkir": setelah langkah berakhir di batas tool, `claude` menunggu hasil tool
// di handler MCP, dan pembaca tetap menampung pesan sampai langkah berikutnya mengambilnya.

import type { PendingToolCalls } from "./claude-agent-tools.js";
import type {
  ClaudeAgentMessage,
  ClaudeAgentQuery,
  ClaudeAgentQueryHandle,
  ClaudeAgentQueryOptions,
  ClaudeAgentUserContent,
  ClaudeAgentUserMessage,
  ClaudeToolResult,
} from "./types.js";

/** Batas waktu `claude` keluar sendiri sesudah giliran selesai. */
const FINISH_GRACE_MS = 5_000;

/** Antrean input untuk `query()`: ditutup saat sesi dihentikan supaya proses `claude` keluar. */
class InputChannel implements AsyncIterable<ClaudeAgentUserMessage> {
  private readonly queue: ClaudeAgentUserMessage[] = [];
  private wake: (() => void) | undefined;
  private closed = false;

  push(message: ClaudeAgentUserMessage): void {
    if (this.closed) return;
    this.queue.push(message);
    this.wake?.();
  }

  close(): void {
    this.closed = true;
    this.wake?.();
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<ClaudeAgentUserMessage> {
    while (true) {
      const next = this.queue.shift();
      if (next) {
        yield next;
        continue;
      }
      if (this.closed) return;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
  }
}

export interface ClaudeAgentSessionInit {
  readonly query: ClaudeAgentQuery;
  readonly options: ClaudeAgentQueryOptions;
  /** Pesan user pertama (riwayat atau hanya pesan yang belum dilihat Claude). */
  readonly content: ClaudeAgentUserContent;
  readonly pending: PendingToolCalls;
  /** Controller yang sama dengan `options.abortController`; dibatalkan saat `stop()`. */
  readonly abort: AbortController;
}

export class ClaudeAgentSession {
  readonly pending: PendingToolCalls;
  /** Waktu `query()` dipanggil (ms epoch); dasar pengukuran biaya start/restart. */
  readonly startedAt = Date.now();
  private readonly input = new InputChannel();
  private readonly handle: ClaudeAgentQueryHandle;
  private readonly abort: AbortController;
  private readonly buffer: ClaudeAgentMessage[] = [];
  private wake: (() => void) | undefined;
  private failure: Error | undefined;
  private onEnd: (() => void) | undefined;
  private finished = false;
  private stopped = false;

  constructor(init: ClaudeAgentSessionInit) {
    this.pending = init.pending;
    this.abort = init.abort;
    this.input.push({
      type: "user",
      message: { role: "user", content: init.content as never },
      parent_tool_use_id: null,
    });
    this.handle = init.query({ prompt: this.input, options: init.options });
    void this.pump();
  }

  /** Pembaca tunggal iterator SDK, termasuk saat sesi diparkir. */
  private async pump(): Promise<void> {
    try {
      for await (const message of this.handle) {
        this.buffer.push(message);
        this.wake?.();
      }
    } catch (error) {
      // Gagal karena `stop()` bukan kegagalan Claude.
      if (!this.stopped) this.failure = error instanceof Error ? error : new Error(String(error));
    } finally {
      this.finished = true;
      this.onEnd?.();
      this.wake?.();
    }
  }

  /** Berhenti, selesai, atau rusak: proses ini tidak bisa dilanjutkan lagi. */
  get ended(): boolean {
    return this.finished || this.stopped || this.failure !== undefined;
  }

  /** Pesan SDK berikutnya; melempar bila proses berhenti atau gagal sebelum langkah selesai. */
  async next(): Promise<ClaudeAgentMessage> {
    while (true) {
      const message = this.buffer.shift();
      if (message) return message;
      if (this.failure) throw this.failure;
      if (this.stopped) throw new Error("Claude Agent session was stopped");
      if (this.finished) throw new Error("claude exited before finishing its reply");
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
  }

  /** Kirim hasil tool ZCode; handler MCP yang menahan panggilan dilepas dan `claude` melanjutkan. */
  resume(results: ReadonlyMap<string, ClaudeToolResult>): void {
    for (const [id, result] of results) this.pending.resolve(id, result);
  }

  /** Protokol rusak (mis. tool dipanggil tanpa id): hentikan pembacaan dengan error ini. */
  fail(error: Error): void {
    this.failure ??= error;
    this.wake?.();
  }

  /** Giliran selesai: tutup input supaya `claude` keluar sendiri sesudah menulis transkrip, lalu paksa bila macet. */
  finish(): void {
    if (this.finished || this.stopped) return this.stop();
    this.input.close();
    const timer = setTimeout(() => this.stop(), FINISH_GRACE_MS);
    timer.unref?.();
    this.onEnd = () => {
      clearTimeout(timer);
      this.stop();
    };
  }

  /** Matikan proses `claude` dan lepaskan handler yang menunggu. Aman dipanggil berulang. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.input.close();
    this.pending.cancelAll("Cancelled: the Claude Agent session was stopped.");
    this.abort.abort();
    this.handle.close?.();
    this.wake?.();
  }
}
