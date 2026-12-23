/**
 * Fungu: state + jadwal "lanjut otomatis saat kuota Claude kembali"
 * (docs/fungu/claude-quota-continue.md).
 *
 * State hanya di memori renderer dan dikunci per sesi: pindah tab/chat tetap tersimpan,
 * menutup aplikasi menghentikan jadwal. Tidak ada persistence dan tidak ada jalur tulis
 * kedua — giliran lanjutan tetap dikirim lewat perintah CLI `sendText` oleh pemanggil.
 */
import { useSyncExternalStore } from "react";
import type { ClaudeQuotaLimit } from "@zcode/shared/claude-cli";

/**
 * Instruksi giliran lanjutan untuk model. Permintaan asli sudah ada di konteks Claude. User tidak
 * melihat teks ini: baris bersumber `quotaResume` tampil sebagai penanda tipis.
 */
export const CLAUDE_QUOTA_CONTINUE_PROMPT =
  "The previous turn was cut off by the usage limit, which is now available again. " +
  "Continue the task directly from the point where it stopped. Do not redo finished work, " +
  "do not recap, and do not mention the limit or this message. " +
  "If the last request was not started yet, answer it now.";

/** Margin setelah waktu reset supaya tidak menabrak batas yang baru saja lepas. */
export const CLAUDE_QUOTA_CONTINUE_MARGIN_MS = 10_000;
/** Cadangan saat CLI tidak memberi waktu reset. */
export const CLAUDE_QUOTA_CONTINUE_POLL_MS = 5 * 60_000;
/** Batas total menunggu satu episode kuota. */
export const CLAUDE_QUOTA_CONTINUE_MAX_WAIT_MS = 12 * 60 * 60_000;

export interface ClaudeQuotaContinueEntry {
  /** Episode key: error code + waktu reset, supaya episode baru memulai hitungan dari nol. */
  episode: string;
  /** User mencentang "lanjutkan otomatis". */
  enabled: boolean;
  /** Epoch ms waktu reset dari CLI/teks error. */
  resetAt: number | null;
  /** Batas yang paling menahan giliran (5 jam, mingguan, Opus). */
  limit: ClaudeQuotaLimit;
  /** Epoch ms percobaan lanjutan berikutnya; null = tidak dijadwalkan. */
  nextAttemptAt: number | null;
  /** Percobaan yang sudah dikirim pada episode ini. */
  attempts: number;
  /** Pengiriman sedang berjalan; menahan timer kedua. */
  inFlight: boolean;
  /** Awal episode; dipakai untuk batas 12 jam. */
  waitingSince: number;
  /** User menutup banner untuk episode ini. */
  dismissed: boolean;
}

type Listener = () => void;

const entries = new Map<string, ClaudeQuotaContinueEntry>();
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Snapshot stabil per sesi (referensi berubah hanya saat entry di-patch). */
export function readClaudeQuotaContinueEntry(
  sessionId: string | null,
): ClaudeQuotaContinueEntry | null {
  return sessionId ? (entries.get(sessionId) ?? null) : null;
}

export function patchClaudeQuotaContinueEntry(
  sessionId: string,
  patch: Partial<Omit<ClaudeQuotaContinueEntry, "episode" | "waitingSince">> & {
    episode: string;
    waitingSince?: number;
  },
): ClaudeQuotaContinueEntry {
  const previous = entries.get(sessionId);
  // `null` adalah nilai sah (mis. membatalkan jadwal), jadi patch dibaca per-key, bukan lewat `??`.
  const pick = <K extends keyof ClaudeQuotaContinueEntry>(
    key: K,
    fallback: ClaudeQuotaContinueEntry[K],
  ): ClaudeQuotaContinueEntry[K] =>
    Object.prototype.hasOwnProperty.call(patch, key)
      ? (patch[key] as ClaudeQuotaContinueEntry[K])
      : fallback;
  const next: ClaudeQuotaContinueEntry = {
    episode: patch.episode,
    enabled: pick("enabled", previous?.enabled ?? false),
    resetAt: pick("resetAt", previous?.resetAt ?? null),
    limit: pick("limit", previous?.limit ?? "unknown"),
    nextAttemptAt: pick("nextAttemptAt", null),
    attempts: pick("attempts", previous?.attempts ?? 0),
    inFlight: pick("inFlight", false),
    waitingSince: pick("waitingSince", previous?.waitingSince ?? Date.now()),
    dismissed: pick("dismissed", previous?.dismissed ?? false),
  };
  entries.set(sessionId, next);
  emit();
  return next;
}

export function clearClaudeQuotaContinueEntry(sessionId: string | null): void {
  if (!sessionId || !entries.delete(sessionId)) return;
  emit();
}

/** Hanya untuk test/reset layar; tidak dipakai produk. */
export function resetClaudeQuotaContinueStore(): void {
  entries.clear();
  emit();
}

/** Langganan store untuk komponen; entry null membuat hook tidak menampilkan apa pun. */
export function useClaudeQuotaContinueEntry(
  sessionId: string | null,
): ClaudeQuotaContinueEntry | null {
  return useSyncExternalStore(
    subscribe,
    () => readClaudeQuotaContinueEntry(sessionId),
    () => readClaudeQuotaContinueEntry(sessionId),
  );
}

/**
 * Waktu percobaan lanjutan berikutnya. `null` = menunggu dihentikan karena melewati batas
 * 12 jam; banner lalu hanya menyediakan tombol "Lanjutkan sekarang".
 */
export function resolveClaudeQuotaNextAttempt(input: {
  resetAt: number | null;
  now: number;
  waitingSince: number;
  pollMs?: number;
  maxWaitMs?: number;
}): number | null {
  const pollMs = input.pollMs ?? CLAUDE_QUOTA_CONTINUE_POLL_MS;
  const maxWaitMs = input.maxWaitMs ?? CLAUDE_QUOTA_CONTINUE_MAX_WAIT_MS;
  const due =
    input.resetAt === null
      ? input.now + pollMs
      : Math.max(input.now + 1_000, input.resetAt + CLAUDE_QUOTA_CONTINUE_MARGIN_MS);
  return due > input.waitingSince + maxWaitMs ? null : due;
}
