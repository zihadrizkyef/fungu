import { useCallback, useEffect, useRef } from "react";
import type { SessionPhase } from "@zcode/shared/zcode-protocol-v4";
import {
  CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE,
  claudeQuotaWindowFromText,
  parseClaudeQuotaReset,
} from "@zcode/shared/claude-cli";
import type { ZCodeUiError } from "@/lib/zcodeUiError.js";
import { logger } from "@/logger.js";
import { usesClaudeSubscriptionQuota } from "./claudeAgentProvider.js";
import {
  clearClaudeQuotaContinueEntry,
  patchClaudeQuotaContinueEntry,
  readClaudeQuotaContinueEntry,
  resolveClaudeQuotaNextAttempt,
  useClaudeQuotaContinueEntry,
  type ClaudeQuotaContinueEntry,
} from "./claudeQuotaContinue.js";

export interface UseClaudeQuotaContinueInput {
  sessionId: string | null;
  /** Sesi memakai provider `claude-cli`. */
  isClaudeSession: boolean;
  /** Error proyeksi sesi (`control.lastError`), null bila tidak ada. */
  error: ZCodeUiError | null;
  /** Identitas kemunculan error (berubah tiap event TurnError baru). */
  errorKey: string | null;
  phase: SessionPhase | null;
  /** Pane boleh mengirim perintah (runtime siap, bukan read-only / side chat). */
  canSend: boolean;
  /** Giliran berjalan atau ada antrean; jangan menambah giliran. */
  busy: boolean;
  /** Kirim giliran "continue" ke sesi Claude. `false` = perintah ditolak. */
  dispatchContinue: () => Promise<boolean>;
}

export interface ClaudeQuotaContinueState {
  entry: ClaudeQuotaContinueEntry | null;
  /** Banner kuota Claude harus tampil. */
  visible: boolean;
  /** Menunggu dihentikan karena melewati batas 12 jam. */
  exhausted: boolean;
  setEnabled: (enabled: boolean) => void;
  retryNow: () => void;
  dismiss: () => void;
}

function isQuotaError(error: ZCodeUiError | null, isClaudeSession: boolean): boolean {
  return Boolean(isClaudeSession && error && error.code === CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE);
}

/**
 * Fungu: banner kuota khusus mengambil alih error `fungu.claude.quotaExhausted`, jadi banner
 * error generik tidak boleh menampilkan fakta yang sama sekaligus — tanpa ini user melihat dua
 * popup saat limit habis (docs/fungu/claude-quota-continue.md aturan 10; pola sama dengan
 * `quotaBanner.takesOverError`). Gerbang identik dengan hook: code kuota + sesi langganan Claude.
 * Banner yang sudah ditutup user tidak memunculkan kembali banner generik.
 */
export function claudeQuotaBannerTakesOver(
  error: Pick<ZCodeUiError, "code"> | null,
  providerId: string | null | undefined,
): boolean {
  return (
    error !== null &&
    error.code === CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE &&
    usesClaudeSubscriptionQuota(providerId)
  );
}

/**
 * Fungu: pemilik jadwal "lanjut otomatis saat kuota Claude kembali"
 * (docs/fungu/claude-quota-continue.md).
 *
 * Fakta kuota datang dari error proyeksi (CLI mengirim `rate_limit_event`/teks reset);
 * keputusan menunggu milik store per sesi, sedangkan timer hanya hidup selama pane ter-mount.
 * Giliran lanjutan dikirim pemanggil lewat `dispatchContinue` — hook tidak tahu protokol.
 */
export function useClaudeQuotaContinue(
  input: UseClaudeQuotaContinueInput,
): ClaudeQuotaContinueState {
  const { sessionId, isClaudeSession, error, errorKey, phase, canSend, busy, dispatchContinue } =
    input;
  const entry = useClaudeQuotaContinueEntry(sessionId);
  const quota = isQuotaError(error, isClaudeSession);
  // Error proyeksi dibuat ulang tiap render; efek harus bergantung pada nilai primitif, bukan
  // objeknya, kalau tidak patch store akan memicu render → efek → patch tanpa henti.
  const quotaMessage = quota && error ? error.message : null;
  const quotaDetail = quota && error ? (error.detail ?? null) : null;
  const nonQuotaErrorKey = errorKey && error && !quota ? errorKey : null;

  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;
  const dispatchRef = useRef(dispatchContinue);
  dispatchRef.current = dispatchContinue;

  // Fakta kuota: catat reset time. Rantai menunggu (waitingSince/attempts) dipertahankan selama
  // sesi belum pernah sukses — batas 12 jam harus mengukur seluruh rantai, bukan tiap pesan error.
  useEffect(() => {
    if (!sessionId || quotaMessage === null || !errorKey) return;
    const now = Date.now();
    const quotaText = `${quotaMessage}\n${quotaDetail ?? ""}`;
    const resetAt = parseClaudeQuotaReset(quotaText, now);
    const episode = `${CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE}|${resetAt ?? "unknown"}`;
    const previous = readClaudeQuotaContinueEntry(sessionId);
    // Jendela kuota yang berbeda (waktu reset berubah) membuka kesempatan tampil lagi
    // walau banner sebelumnya sudah ditutup user.
    const sameWindow = previous !== null && previous.resetAt === resetAt;
    const waitingSince = previous?.waitingSince ?? now;
    const enabled = previous?.enabled ?? false;
    patchClaudeQuotaContinueEntry(sessionId, {
      episode,
      resetAt,
      limit: claudeQuotaWindowFromText(quotaText),
      waitingSince,
      enabled,
      attempts: previous?.attempts ?? 0,
      inFlight: false,
      dismissed: sameWindow ? previous.dismissed : false,
      nextAttemptAt: enabled ? resolveClaudeQuotaNextAttempt({ resetAt, now, waitingSince }) : null,
    });
  }, [sessionId, quotaMessage, quotaDetail, errorKey]);

  // Giliran berhasil menutup episode: status centang tidak boleh tertinggal.
  useEffect(() => {
    if (phase !== "completedSuccess") return;
    clearClaudeQuotaContinueEntry(sessionId);
  }, [sessionId, phase]);

  // Error lain di episode yang sama berarti kuota bukan lagi alasan berhenti.
  useEffect(() => {
    if (!sessionId || !nonQuotaErrorKey) return;
    const current = readClaudeQuotaContinueEntry(sessionId);
    if (current && !current.inFlight) clearClaudeQuotaContinueEntry(sessionId);
  }, [sessionId, nonQuotaErrorKey]);

  /** `force` = tombol "Lanjutkan sekarang" (tidak mengubah status centang). */
  const sendNow = useCallback(async (force: boolean): Promise<void> => {
    const currentSession = sessionRef.current;
    if (!currentSession) return;
    const current = readClaudeQuotaContinueEntry(currentSession);
    if (!current || current.inFlight) return;
    if (!current.enabled && !force) return;
    patchClaudeQuotaContinueEntry(currentSession, {
      episode: current.episode,
      inFlight: true,
      attempts: current.attempts + 1,
      nextAttemptAt: null,
    });
    let accepted = false;
    try {
      accepted = await dispatchRef.current();
    } catch (dispatchError) {
      logger.warn("[claude-quota] gagal mengirim giliran lanjutan", {
        error: dispatchError instanceof Error ? dispatchError.message : String(dispatchError),
      });
    }
    if (accepted) return;
    const after = readClaudeQuotaContinueEntry(currentSession);
    if (!after) return;
    patchClaudeQuotaContinueEntry(currentSession, {
      episode: after.episode,
      inFlight: false,
      nextAttemptAt: after.enabled
        ? resolveClaudeQuotaNextAttempt({
            resetAt: after.resetAt,
            now: Date.now(),
            waitingSince: after.waitingSince,
          })
        : null,
    });
  }, []);

  // Timer hanya dipasang saat jadwal aktif dan pane siap mengirim.
  const due = entry?.enabled && !entry.inFlight ? entry.nextAttemptAt : null;
  useEffect(() => {
    if (due === null || !canSend || busy) return;
    const delay = Math.max(0, due - Date.now());
    const timer = window.setTimeout(() => {
      void sendNow(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [due, canSend, busy, sendNow]);

  const setEnabled = useCallback((enabled: boolean) => {
    const currentSession = sessionRef.current;
    if (!currentSession) return;
    const current = readClaudeQuotaContinueEntry(currentSession);
    if (!current) return;
    const now = Date.now();
    patchClaudeQuotaContinueEntry(currentSession, {
      episode: current.episode,
      enabled,
      dismissed: false,
      inFlight: false,
      attempts: enabled ? current.attempts : 0,
      // Rantai yang sudah berhenti (null) dimulai ulang saat user mencentang lagi.
      waitingSince: enabled && current.nextAttemptAt === null ? now : current.waitingSince,
      nextAttemptAt: enabled
        ? resolveClaudeQuotaNextAttempt({
            resetAt: current.resetAt,
            now,
            waitingSince: current.nextAttemptAt === null ? now : current.waitingSince,
          })
        : null,
    });
  }, []);

  const dismiss = useCallback(() => {
    const currentSession = sessionRef.current;
    if (!currentSession) return;
    const current = readClaudeQuotaContinueEntry(currentSession);
    if (!current) return;
    patchClaudeQuotaContinueEntry(currentSession, {
      episode: current.episode,
      enabled: false,
      dismissed: true,
      inFlight: false,
      nextAttemptAt: null,
    });
  }, []);

  const retryNow = useCallback(() => {
    void sendNow(true);
  }, [sendNow]);

  // Saat giliran benar-benar berjalan (termasuk giliran lanjutan yang baru dikirim) banner
  // disembunyikan: status menunggu hanya relevan ketika sesi sedang terhenti.
  const visible = Boolean(entry && !entry.dismissed && !busy && (quota || entry.enabled));
  const exhausted = Boolean(entry?.enabled && !entry.inFlight && entry.nextAttemptAt === null);
  return { entry, visible, exhausted, setEnabled, retryNow, dismiss };
}
