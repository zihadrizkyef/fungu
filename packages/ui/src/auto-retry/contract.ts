/**
 * Public contract of the Fungu auto retry module (docs/fungu/auto-retry-error.md):
 * the retry schedule, the retryable-error policy, and the failed-turn controller that
 * SessionPane wires to `editUserQuery`.
 */
import type { SessionPhase } from "@zcode/shared/zcode-protocol-v4";
import type { ZCodeUiError } from "@/lib/zcodeUiError.js";

/**
 * Jeda percobaan ulang otomatis. Total ±35 detik supaya seluruh rantai masih di dalam TTL
 * prompt cache; melewati itu biaya percobaan ulang menjadi penuh.
 */
export const AUTO_RETRY_DELAYS_MS = [5_000, 10_000, 20_000] as const;

export const AUTO_RETRY_MAX_ATTEMPTS = AUTO_RETRY_DELAYS_MS.length;

/** Satu percobaan ulang yang sedang menunggu jadwalnya. */
export interface PendingAutoRetry {
  /** Epoch ms kapan percobaan dijalankan (dipakai notice untuk hitung mundur). */
  retryAt: number;
  /** Nomor percobaan yang akan dijalankan (1-based). */
  attempt: number;
  maxAttempts: number;
}

export interface AutoRetryFailedTurnState {
  pending: PendingAutoRetry | null;
  /** Error saat ini layak diulang dan giliran tidak sedang berjalan (tombol Retry manual). */
  canRetry: boolean;
  /** Hentikan jadwal retry dan jangan ulangi tanda tangan error ini. */
  cancel: () => void;
  /** Jalankan percobaan ulang sekarang, tanpa menunggu jadwal. */
  retryNow: () => void;
}

export interface AutoRetryFailedTurnInput {
  sessionId: string | null;
  /** Error proyeksi yang sedang tampil (null = sudah ditutup/diganti error lain). */
  error: ZCodeUiError | null;
  /** Pane boleh menjalankan perintah retry (bukan read-only / side chat). */
  enabled: boolean;
  phase: SessionPhase | null;
  canStop: boolean;
  /** Retry model internal masih berjalan; tunggu sampai giliran benar-benar berakhir. */
  apiRetryPending: boolean;
  queueLength: number;
  /** Baris pesan user terakhir bisa diulang lewat `editUserQuery`. */
  turnRetryable: boolean;
  /**
   * Jalankan `editUserQuery` dengan input asli. `false` = perintah ditolak; rantai retry
   * dihentikan supaya tidak berulang tanpa hasil.
   */
  retry: () => Promise<boolean>;
}
