import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "@/logger.js";
import {
  AUTO_RETRY_MAX_ATTEMPTS,
  type AutoRetryFailedTurnInput,
  type AutoRetryFailedTurnState,
  type PendingAutoRetry,
} from "./contract.js";
import { autoRetryDelayMs, buildAutoRetrySignature, isAutoRetryableError } from "./retryPolicy.js";

interface RetryChain {
  signature: string;
  attempts: number;
  /** User membatalkan atau perintah ditolak: jangan jadwalkan lagi untuk tanda tangan ini. */
  suppressed: boolean;
}

/**
 * Fungu: jadwalkan pengulangan giliran yang gagal karena error transient
 * (docs/fungu/auto-retry-error.md).
 *
 * Pemilik tunggal timer dan jumlah percobaan. State hanya di memori pane: tidak ada
 * persistensi dan tidak ada jalur tulis kedua — eksekusi tetap lewat perintah CLI
 * `editUserQuery` yang dikirim pemanggil lewat `retry`.
 */
export function useAutoRetryFailedTurn(input: AutoRetryFailedTurnInput): AutoRetryFailedTurnState {
  const { sessionId, error, enabled, phase, canStop, apiRetryPending, queueLength, turnRetryable } =
    input;
  const signature = error ? buildAutoRetrySignature(sessionId, error) : null;
  const retryable = Boolean(signature) && isAutoRetryableError(error);
  const eligible =
    retryable &&
    enabled &&
    turnRetryable &&
    !canStop &&
    !apiRetryPending &&
    queueLength === 0 &&
    phase === "error";

  const chainRef = useRef<RetryChain | null>(null);
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<PendingAutoRetry | null>(null);
  const retryRef = useRef(input.retry);
  retryRef.current = input.retry;
  const [pending, setPending] = useState<PendingAutoRetry | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearPending = useCallback(() => {
    clearTimer();
    if (pendingRef.current !== null) {
      pendingRef.current = null;
      setPending(null);
    }
  }, [clearTimer]);

  // Giliran sukses menutup rantai: error berikutnya adalah masalah baru, bukan lanjutan.
  useEffect(() => {
    if (phase !== "completedSuccess") return;
    chainRef.current = null;
    clearPending();
  }, [phase, clearPending]);

  useEffect(() => {
    if (!eligible || !signature) {
      clearPending();
      return;
    }
    const previous = chainRef.current;
    const chain =
      previous?.signature === signature
        ? previous
        : (chainRef.current = { signature, attempts: 0, suppressed: false });
    // Tanda tangan baru (sesi/error lain) tidak mewarisi jadwal lama; tanpa ini pending lama
    // bisa dianggap "sudah terpasang" sehingga timer baru tidak pernah dipasang.
    if (previous?.signature !== signature) clearPending();
    if (chain.suppressed || chain.attempts >= AUTO_RETRY_MAX_ATTEMPTS) {
      clearPending();
      return;
    }
    // Jadwal untuk percobaan ini sudah terpasang; jangan pasang timer kedua.
    if (pendingRef.current?.attempt === chain.attempts + 1) return;

    const delayMs = autoRetryDelayMs(chain.attempts);
    if (delayMs === undefined) {
      clearPending();
      return;
    }
    const scheduledAttempt = chain.attempts + 1;
    const nextPending: PendingAutoRetry = {
      retryAt: Date.now() + delayMs,
      attempt: scheduledAttempt,
      maxAttempts: AUTO_RETRY_MAX_ATTEMPTS,
    };
    clearTimer();
    pendingRef.current = nextPending;
    setPending(nextPending);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      pendingRef.current = null;
      setPending(null);
      // Catat percobaan sebelum dispatch: bila turn berikutnya gagal dengan error yang sama,
      // jadwal berikutnya memakai delay selanjutnya, bukan mengulang delay pertama.
      const current = chainRef.current;
      if (current?.signature === signature) current.attempts += 1;
      void retryRef
        .current()
        .then((accepted) => {
          if (accepted) return;
          if (current?.signature === signature) current.suppressed = true;
          logger.warn("[auto-retry] percobaan ulang ditolak; rantai dihentikan");
        })
        .catch((retryError: unknown) => {
          if (current?.signature === signature) current.suppressed = true;
          logger.warn("[auto-retry] percobaan ulang gagal", {
            error: retryError instanceof Error ? retryError.message : String(retryError),
          });
        });
    }, delayMs);

    return clearTimer;
  }, [eligible, signature, clearPending, clearTimer]);

  const cancel = useCallback(() => {
    if (chainRef.current) chainRef.current.suppressed = true;
    clearPending();
  }, [clearPending]);

  const retryNow = useCallback(() => {
    const chain = chainRef.current;
    if (chain) chain.attempts = Math.min(chain.attempts + 1, AUTO_RETRY_MAX_ATTEMPTS);
    clearPending();
    void retryRef
      .current()
      .then((accepted) => {
        if (!accepted) logger.warn("[auto-retry] retry manual ditolak");
      })
      .catch((retryError: unknown) => {
        logger.warn("[auto-retry] retry manual gagal", {
          error: retryError instanceof Error ? retryError.message : String(retryError),
        });
      });
  }, [clearPending]);

  const canRetry = Boolean(
    retryable &&
    enabled &&
    turnRetryable &&
    !canStop &&
    !apiRetryPending &&
    queueLength === 0 &&
    phase === "error",
  );
  return { pending, canRetry, cancel, retryNow };
}
