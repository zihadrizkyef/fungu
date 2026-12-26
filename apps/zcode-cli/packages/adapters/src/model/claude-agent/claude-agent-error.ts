// ============================================================
// Klasifikasi error Claude Agent ke kode ZCode (docs/fungu/claude-sebagai-model.md, C2)
// ============================================================
//
// Satu klasifikator dipakai bersama jalur `claude-cli` (`classifyClaudeChatError`), jadi kode
// `fungu.claude.loginRequired` / `fungu.claude.quotaExhausted` sama persis dengan yang dibaca UI.
// Pesan asli dari Claude tidak dibuang: tetap ada di `cause`.

import {
  classifyClaudeChatError,
  readClaudeQuotaEvent,
  type ClaudeChatErrorCode,
  type ClaudeChatErrorContext,
} from "@zcode/shared/claude-cli";
import type { ClaudeAgentMessage } from "./types.js";

export type ClaudeAgentErrorCode = ClaudeChatErrorCode;

/** Teks pengganti untuk `error` pada pesan asisten sintetis (SDK memberi kode, bukan kalimat). */
const ASSISTANT_ERROR_TEXT: Readonly<Record<string, string>> = {
  authentication_failed: "Failed to authenticate (authentication_failed)",
  oauth_org_not_allowed: "OAuth organization not allowed: failed to authenticate",
  cloud_credential_error: "Failed to authenticate: cloud credential error",
  verification_required: "Verification required: not logged in",
  account_on_hold: "Account on hold",
  billing_error: "Billing error",
  invalid_request: "Invalid request",
  model_not_found: "Model not found",
  overloaded: "Claude is overloaded",
  server_error: "Claude returned a server error",
  max_output_tokens: "Maximum output tokens reached",
};

export interface ClaudeAgentFailureInput {
  /** Teks error dari `result` atau pesan exception; kosong bila hanya ada kode asisten. */
  readonly text?: string;
  /** `error` pada pesan asisten sintetis (mis. `rate_limit`, `authentication_failed`). */
  readonly assistantError?: string;
  readonly apiStatus?: number;
  /** Fakta kuota dari `rate_limit_event` terakhir. */
  readonly quota?: ClaudeChatErrorContext;
}

export interface ClaudeAgentRequestErrorOptions {
  readonly code: ClaudeAgentErrorCode;
  /** Pesan asli dari Claude/SDK. */
  readonly cause?: Error;
  readonly apiStatus?: number;
  readonly retryable?: boolean;
  readonly quotaResetAt?: number | null;
}

/**
 * Kegagalan terminal dari Claude Agent. `code` mengikuti kode kartu error chat (`fungu.claude.*`);
 * runner ZCode membungkusnya jadi `model_request_failed` dan menyimpan error ini di `cause`.
 */
export class ClaudeAgentRequestError extends Error {
  readonly isClaudeAgentRequestError = true;
  readonly code: ClaudeAgentErrorCode;
  /** Dibaca `isProviderMarkedRetryable`: batas langganan dan login tidak boleh diulang otomatis. */
  readonly isRetryable: boolean;
  readonly apiStatus?: number;
  readonly quotaResetAt?: number | null;
  override readonly cause?: Error;

  constructor(message: string, options: ClaudeAgentRequestErrorOptions) {
    super(message);
    this.name = "ClaudeAgentRequestError";
    this.code = options.code;
    this.cause = options.cause;
    this.apiStatus = options.apiStatus;
    this.isRetryable = options.retryable ?? false;
    this.quotaResetAt = options.quotaResetAt;
  }
}

export function isClaudeAgentRequestError(error: unknown): error is ClaudeAgentRequestError {
  return (
    error instanceof Error &&
    (error as { isClaudeAgentRequestError?: unknown }).isClaudeAgentRequestError === true
  );
}

/** Fakta kuota dari `rate_limit_event`, dalam bentuk yang diterima `classifyClaudeChatError`. */
export function quotaContextOf(message: ClaudeAgentMessage): ClaudeChatErrorContext | undefined {
  if (message.type !== "rate_limit_event") return undefined;
  const info = readClaudeQuotaEvent(message as unknown as Record<string, unknown>);
  if (!info) return undefined;
  return {
    quotaResetAt: info.resetAt,
    quotaLimit: info.limit,
    quotaRejected: info.status === "rejected",
  };
}

function isTransientStatus(status: number | undefined): boolean {
  return status !== undefined && (status === 429 || status === 529 || status >= 500);
}

/**
 * `claude` gagal tersambung sebelum ada respons HTTP (TLS dicegat, koneksi putus, DNS).
 * 修复依据：运营商会偶发劫持 HTTPS，`claude` 对证书错误不自行重试且没有 api_error_status，
 * 之前被判为不可重试，一次瞬时劫持就终止整个回合。证书校验保持开启，这里只允许重试。
 */
function isConnectionFailure(text: string): boolean {
  return /^(?:API Error: )?Unable to connect to API/iu.test(text);
}

/** Ubah satu kegagalan Claude jadi `ClaudeAgentRequestError` berkode `fungu.claude.*`. */
export function classifyClaudeAgentFailure(input: ClaudeAgentFailureInput): ClaudeAgentRequestError {
  const original =
    input.text?.trim() ||
    (input.assistantError ? ASSISTANT_ERROR_TEXT[input.assistantError] : undefined) ||
    "Claude Agent could not finish its reply";
  const classified = classifyClaudeChatError(original, input.quota);
  const cause = new Error(original);
  const retryable =
    classified.code === "fungu.claude.processExited" ||
    (classified.code === "fungu.claude.error" &&
      (isTransientStatus(input.apiStatus) ||
        (input.apiStatus === undefined && isConnectionFailure(original))));
  return new ClaudeAgentRequestError(classified.message, {
    code: classified.code,
    cause,
    apiStatus: input.apiStatus,
    retryable,
    quotaResetAt: input.quota?.quotaResetAt,
  });
}

/** Exception dari SDK/proses (mis. `claude` keluar dengan kode 1) -> error terklasifikasi. */
export function classifyClaudeAgentThrown(
  error: unknown,
  quota?: ClaudeChatErrorContext,
): Error {
  if (isClaudeAgentRequestError(error)) return error;
  // Abort bukan kegagalan Claude; biarkan lewat apa adanya supaya runner membacanya sebagai batal.
  if (error instanceof Error && error.name === "AbortError") return error;
  const text = error instanceof Error ? error.message : String(error);
  const failure = classifyClaudeAgentFailure({ text, quota });
  return new ClaudeAgentRequestError(failure.message, {
    code: failure.code,
    cause: error instanceof Error ? error : failure.cause,
    retryable: failure.isRetryable,
  });
}
