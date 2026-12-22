// ============================================================
// Registri proses `claude` yang diparkir (docs/fungu/claude-sebagai-model.md, C2: R3 dan R4)
// ============================================================
//
// Alur satu putaran tool:
//   doStream #1: Claude memanggil tool ZCode -> model mengeluarkan `tool-call` + `finish(tool-calls)`,
//                stream ditutup, proses `claude` DIPARKIR di sini (handler MCP menunggu hasil).
//   ZCode menjalankan tool (izin/mode milik ZCode), lalu memanggil doStream #2 dengan hasilnya.
//   doStream #2: registri mencocokkan `toolCallId` hasil dengan proses yang diparkir, hasil
//                dikirim ke handler MCP, dan langkah berikutnya dibaca dari proses yang sama.
//
// Pencocokan memakai `toolCallId` (id `tool_use` Claude, unik global), jadi tidak butuh kunci
// sesi. Bila tidak ada yang cocok (proses mati, daftar tool berubah, hasil tidak lengkap),
// pemanggil memulai proses baru: meneruskan sesi `claude` tersimpan, atau dari transkrip riwayat (R4, C11).

import type { Logger } from "@zcode/contracts";
import type { ClaudeAgentSession } from "./claude-agent-session.js";

/** Proses yang tidak dilanjutkan dalam waktu ini dimatikan (user membatalkan saat tool berjalan, dsb.). */
export const CLAUDE_AGENT_PARKED_TTL_MS = 30 * 60_000;

export interface ParkedClaudeSession {
  readonly session: ClaudeAgentSession;
  /** Sidik jari opsi peluncuran (model, system, daftar tool, effort); beda berarti proses harus di-restart. */
  readonly signature: string;
  /** Id `tool_use` yang menunggu hasil. */
  readonly waiting: readonly string[];
  /** Kunci sesi ZCode opsional; request segar dengan kunci sama mematikan proses yang diparkir. */
  readonly sessionKey?: string;
}

export interface ClaudeAgentSessionStats {
  /** Proses `claude` yang dimulai (termasuk restart). */
  starts: number;
  /** Restart karena proses yang diparkir tidak bisa dilanjutkan (R4). */
  restarts: number;
  /** Proses baru yang meneruskan sesi `claude` tersimpan (C11). */
  resumes: number;
  /** Lanjutan yang berhasil memakai proses yang diparkir. */
  continuations: number;
  /** Ms dari `query()` sampai pesan `system/init` pada start terakhir. */
  lastStartupMs?: number;
  /** Ms start terakhir yang merupakan restart. */
  lastRestartStartupMs?: number;
}

export type RestartReason = "launch-changed" | "incomplete-results" | "no-live-process";

interface Entry extends ParkedClaudeSession {
  timer: ReturnType<typeof setTimeout>;
}

export class ClaudeAgentSessionRegistry {
  private readonly parked = new Set<Entry>();
  readonly stats: ClaudeAgentSessionStats = {
    starts: 0,
    restarts: 0,
    resumes: 0,
    continuations: 0,
  };

  constructor(
    private readonly ttlMs: number = CLAUDE_AGENT_PARKED_TTL_MS,
    private readonly logger?: Logger,
  ) {}

  get size(): number {
    return this.parked.size;
  }

  park(parked: ParkedClaudeSession): void {
    const entry: Entry = {
      ...parked,
      timer: setTimeout(() => {
        this.parked.delete(entry);
        this.logger?.info("Claude Agent parked session expired", { waiting: entry.waiting.length });
        entry.session.stop();
      }, this.ttlMs),
    };
    // Timer tidak boleh menahan proses CLI tetap hidup.
    entry.timer.unref?.();
    this.parked.add(entry);
  }

  /**
   * Ambil proses yang diparkir untuk hasil tool yang masuk (dilepas dari registri; pemanggil
   * jadi pemiliknya). `complete` = semua id yang ditunggu ada hasilnya. Proses yang hanya
   * sebagian tercakup tidak bisa dilanjutkan lagi, jadi dikembalikan agar pemanggil mematikannya.
   */
  take(
    resultIds: ReadonlySet<string>,
  ): { parked: ParkedClaudeSession; complete: boolean } | undefined {
    for (const entry of this.parked) {
      if (!entry.waiting.some((id) => resultIds.has(id))) continue;
      this.release(entry);
      return {
        parked: entry,
        complete: entry.waiting.every((id) => resultIds.has(id)) && !entry.session.ended,
      };
    }
    return undefined;
  }

  /**
   * Matikan proses yang diparkir untuk tool yang sudah tercatat di riwayat tanpa hasilnya di ekor
   * prompt: ZCode sudah menutup panggilan itu (batal/gagal), jadi tidak ada yang akan melanjutkannya.
   */
  stopAnswered(toolCallIds: ReadonlySet<string>): void {
    if (toolCallIds.size === 0) return;
    for (const entry of this.parked) {
      if (!entry.waiting.some((id) => toolCallIds.has(id))) continue;
      this.release(entry);
      this.logger?.info("Claude Agent parked session closed: its tool call was closed by ZCode", {
        waiting: entry.waiting.length,
      });
      entry.session.stop();
    }
  }

  /** Request segar untuk sesi ZCode ini membatalkan putaran tool yang tertinggal. */
  stopSessionKey(sessionKey: string): void {
    for (const entry of this.parked) {
      if (entry.sessionKey !== sessionKey) continue;
      this.release(entry);
      entry.session.stop();
    }
  }

  stopAll(): void {
    for (const entry of this.parked) {
      this.release(entry);
      entry.session.stop();
    }
  }

  private release(entry: Entry): void {
    clearTimeout(entry.timer);
    this.parked.delete(entry);
  }
}

/** Registri bersama proses ini: model dibuat ulang per request, proses yang diparkir tidak boleh ikut hilang. */
export const defaultClaudeAgentSessions = new ClaudeAgentSessionRegistry();

/** Matikan semua proses `claude` yang diparkir (mis. saat shutdown). */
export function stopAllClaudeAgentSessions(): void {
  defaultClaudeAgentSessions.stopAll();
}
