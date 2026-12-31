import type { ZCodeUiError } from "@/lib/zcodeUiError.js";
import { isRequestVerificationConfigNetworkError } from "@/request-security-edition/errors.js";
import { AUTO_RETRY_DELAYS_MS, AUTO_RETRY_MAX_ATTEMPTS } from "./contract.js";

/**
 * Fungu: auto retry giliran setelah error transient (docs/fungu/auto-retry-error.md).
 *
 * Kenapa mengulang input yang sama, bukan menambah prompt "continue": retry memakai
 * `editUserQuery` (rewind + kirim ulang teks asli) sehingga array pesan yang dikirim sama
 * dengan percobaan yang gagal. Breakpoint cache provider dipasang pada pesan non-system
 * terakhir, jadi prefix percakapan yang sudah ter-cache tetap terpakai dan tidak ada pesan
 * user baru yang menambah token tail.
 */

export { AUTO_RETRY_DELAYS_MS, AUTO_RETRY_MAX_ATTEMPTS };

/** Alasan atribusi yang menandakan kegagalan sementara di sisi provider/jaringan. */
const RETRYABLE_ATTRIBUTION_REASONS = new Set([
  "rate_limited",
  "network_error",
  "server_error",
  "timeout",
  "stream_idle_timeout",
  "stale_connection",
  "provider_overloaded",
]);

/**
 * Kode error terminal yang tidak akan berubah bila diulang (auth, konfigurasi model,
 * konteks, pembatalan, kuota jangka panjang). Dicek lebih dulu supaya pola pesan tidak
 * membalik keputusan.
 */
const NON_RETRYABLE_CODES = new Set([
  "provider_not_configured",
  "model_not_found",
  "model_config_missing",
  "invalid_model_request",
  "invalid_model_selection",
  "invalid_model_response",
  "model_context_exceeded",
  "model_request_cancelled",
  "provider_not_found",
  "fungu.claude.loginrequired",
  // Kuota langganan Claude pulih dalam hitungan jam, bukan detik; ditangani banner lanjut
  // otomatis (docs/fungu/claude-quota-continue.md), bukan retry 5s/10s/20s.
  "fungu.claude.quotaexhausted",
  // ChatGPT: login, izin, kelayakan, kuota, dan model tidak berubah bila diulang
  // (docs/fungu/chatgpt-sebagai-model.md §5).
  "fungu.chatgpt.quotaexhausted",
  "fungu.chatgpt.noteligible",
  "fungu.chatgpt.plannotgranted",
  "fungu.chatgpt.loginrequired",
  "fungu.chatgpt.sessionrevoked",
  "fungu.chatgpt.modelunavailable",
  "fungu.chatgpt.unsupported",
  "fungu.chatgpt.desktoponly",
  "fault.runtime.hookblocked",
  "zcode_bigmodel_team_plan_member_required",
]);

/** Business code provider: transient (boleh diulang) dan kuota jangka panjang (tidak). */
const RETRYABLE_PROVIDER_CODES = new Set([
  "3008",
  "3009",
  "3010",
  "1302",
  "1303",
  "1305",
  "2007",
  "429",
]);
const NON_RETRYABLE_PROVIDER_CODES = new Set([
  "1005",
  "1006",
  "1113",
  "1261",
  "1304",
  "1308",
  "1309",
  "1310",
  "1311",
  "1313",
  "3001",
  "3006",
  "3007",
  "3102",
  "3106",
]);

/**
 * Cadangan bila kode/atribusi tidak lengkap: pesan provider mentah seperti
 * "user concurrency limit exceeded" tetap dikenali sebagai transient.
 */
const RETRYABLE_MESSAGE_PATTERN =
  /concurren\w*[\s\S]{0,40}?limit|rate[\s_-]*limit|too many requests|temporarily unavailable|overloaded|server is busy|timed? out|timeout|econnreset|epipe|socket hang up|fetch failed|network error/i;

function normalized(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toLowerCase() : undefined;
}

/**
 * Apakah error terminal satu giliran layak diulang otomatis.
 *
 * Hanya kegagalan sementara yang lolos: retry tidak mengubah hasil untuk auth, model
 * hilang, konteks terlampaui, pembatalan, atau kuota yang baru pulih di waktu reset.
 */
export function isAutoRetryableError(error: ZCodeUiError | null | undefined): boolean {
  if (!error) return false;
  // Error baca konfigurasi request-verification punya alur manual sendiri (handleRetryConfigRead).
  if (isRequestVerificationConfigNetworkError(error)) return false;

  const code = normalized(error.code);
  const attributionCode = normalized(error.attribution?.providerErrorCode);
  const statusCode = error.attribution?.statusCode;

  if (code && NON_RETRYABLE_CODES.has(code)) return false;
  // Kode ChatGPT bisa hanya ada di atribusi (code tetap `model_request_failed`).
  if (attributionCode && NON_RETRYABLE_CODES.has(attributionCode)) return false;
  if (attributionCode && NON_RETRYABLE_PROVIDER_CODES.has(attributionCode)) return false;
  if (code && NON_RETRYABLE_PROVIDER_CODES.has(code)) return false;

  if (error.attribution?.retryable === true) return true;
  if (attributionCode && RETRYABLE_PROVIDER_CODES.has(attributionCode)) return true;
  if (code && RETRYABLE_PROVIDER_CODES.has(code)) return true;
  if (statusCode === 429 || (statusCode !== undefined && statusCode >= 500)) return true;
  if (code === "model_rate_limited" || code === "model_request_timeout") return true;

  if (code === "model_request_failed") {
    const reason = normalized(error.attribution?.reason);
    if (reason && RETRYABLE_ATTRIBUTION_REASONS.has(reason)) return true;
  }

  return RETRYABLE_MESSAGE_PATTERN.test(
    `${error.message}\n${error.underlyingErrorMessage ?? ""}\n${error.detail ?? ""}`,
  );
}

/** Tanda tangan satu rantai retry: error yang sama untuk sesi yang sama. */
export function buildAutoRetrySignature(
  sessionId: string | null,
  error: Pick<ZCodeUiError, "code" | "message">,
): string {
  return `${sessionId ?? ""}\u0000${error.code ?? ""}\u0000${error.message}`;
}

/** Jeda untuk percobaan ke-`attempt` (0-based). undefined = anggaran habis. */
export function autoRetryDelayMs(attempt: number): number | undefined {
  return AUTO_RETRY_DELAYS_MS[attempt];
}
