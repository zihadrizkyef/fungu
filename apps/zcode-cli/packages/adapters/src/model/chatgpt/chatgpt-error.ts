// Fungu: galat provider ChatGPT (docs/fungu/chatgpt-sebagai-model.md, bagian "Galat").
import type { ModelInvocationContext } from "@zcode/contracts";
import { ZCODE_PROVIDER_PROJECT_TOKEN_NETWORK_ERROR } from "@zcode/shared";
import { CHATGPT_PROVIDER_ID, type ChatGptErrorCode } from "@zcode/shared/chatgpt";

export type ChatGptErrorKind = ChatGptErrorCode extends `fungu.chatgpt.${infer K}` ? K : never;

export interface ChatGptRequestErrorOptions {
  kind: ChatGptErrorKind;
  message?: string;
  httpStatus?: number;
  upstreamCode?: string;
  param?: string;
  requestId?: string;
  /** Kode JSON-RPC dari Host; dipertahankan supaya runner tetap mengenali gagal sementara. */
  hostCode?: number;
}

/**
 * Sengaja berbentuk ProviderBusinessError (name + penanda): classifier, konteks adapter error, dan
 * payload UI lalu membawa `providerCode` utuh tanpa cabang khusus di kode bersama.
 *
 * Status HTTP hanya disimpan di `httpStatus`. `responseStatus`/`statusCode` cuma diisi untuk 401
 * (memicu refresh paksa); 429 di bidang itu akan membuat kuota habis diulang otomatis.
 */
export class ChatGptRequestError extends Error {
  readonly isProviderBusinessError = true;
  readonly providerId = CHATGPT_PROVIDER_ID;
  readonly providerKind = "openai";
  readonly code: ChatGptErrorCode | number;
  readonly providerCode: ChatGptErrorCode;
  readonly providerMessage: string;
  readonly providerRequestId?: string;
  readonly requestId?: string;
  readonly httpStatus?: number;
  readonly statusCode?: number;
  readonly responseStatus?: number;
  readonly isRetryable: boolean;
  readonly responseBodySummary: Record<string, unknown>;

  constructor(options: ChatGptRequestErrorOptions) {
    const providerCode: ChatGptErrorCode = `fungu.chatgpt.${options.kind}`;
    const message = options.message || providerCode;
    super(message);
    this.name = "ProviderBusinessError";
    this.providerCode = providerCode;
    this.code = options.hostCode ?? providerCode;
    this.providerMessage = message;
    this.providerRequestId = options.requestId;
    this.requestId = options.requestId;
    this.httpStatus = options.httpStatus;
    this.isRetryable = options.kind === "unavailable" || options.kind === "streamInterrupted";
    if (options.kind === "sessionRevoked" && options.httpStatus === 401) {
      this.statusCode = 401;
      this.responseStatus = 401;
    }
    this.responseBodySummary = {
      httpStatus: options.httpStatus,
      upstreamCode: options.upstreamCode,
      param: options.param,
      requestId: options.requestId,
    };
  }
}

const KIND_BY_UPSTREAM_CODE: Readonly<Record<string, ChatGptErrorKind>> = {
  subscription_sharing_usage_limit_exceeded: "quotaExhausted",
  subscription_sharing_user_not_eligible: "notEligible",
  subscription_sharing_route_not_supported: "notEligible",
  chatpass_v2_scope_not_authorized: "notEligible",
  chatpass_v2_invalid_authorization_context: "notEligible",
  token_revoked: "sessionRevoked",
  invalid_api_key: "sessionRevoked",
  subscription_sharing_invalid_user: "sessionRevoked",
  subscription_sharing_usage_unavailable: "unavailable",
  subscription_sharing_user_unavailable: "unavailable",
  server_error: "unavailable",
  model_not_found: "modelUnavailable",
  subscription_sharing_unsupported_capability: "unsupported",
};

export interface ChatGptUpstreamFailure {
  httpStatus?: number;
  code?: string;
  message?: string;
  param?: string;
  requestId?: string;
  /** Body `{"detail": "..."}` tanpa kode. */
  detailOnly?: boolean;
}

/** `undefined` berarti galat diteruskan apa adanya (mis. konteks terlalu panjang). */
export function mapChatGptFailure(
  failure: ChatGptUpstreamFailure,
): ChatGptRequestError | undefined {
  const { httpStatus, code, param, requestId } = failure;
  let kind = code ? KIND_BY_UPSTREAM_CODE[code] : undefined;
  if (!kind && httpStatus === 401) kind = "sessionRevoked";
  if (!kind && httpStatus === 403 && failure.detailOnly) kind = "notEligible";
  if (!kind && httpStatus !== undefined && httpStatus >= 500) kind = "unavailable";
  if (!kind) return undefined;
  const message = failure.message ?? code;
  return new ChatGptRequestError({
    kind,
    message:
      kind === "unsupported" && param && !message?.includes(param)
        ? `${message ?? "Unsupported capability"} (param: ${param})`
        : message,
    // response.failed di tengah stream tidak punya status HTTP; token dicabut tetap perlu refresh.
    httpStatus: httpStatus ?? (kind === "sessionRevoked" ? 401 : undefined),
    upstreamCode: code,
    param,
    requestId,
  });
}

type RefreshAuth = NonNullable<ModelInvocationContext["refreshRuntimeHeadersBeforeAttempt"]>;

/** Token ChatGPT hanya datang dari Host desktop; kegagalan Host diubah menjadi galat bertipe. */
export function createChatGptRequestAuthRefresh(refresh: RefreshAuth | undefined): RefreshAuth {
  return async (input) => {
    if (!refresh) throw new ChatGptRequestError({ kind: "desktopOnly" });
    try {
      return await refresh(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const kind = /^fungu\.chatgpt\.([A-Za-z]+)$/.exec(message)?.[1] as
        | ChatGptErrorKind
        | undefined;
      if (!kind) throw error;
      const hostCode = (error as { code?: unknown }).code;
      throw new ChatGptRequestError({
        kind,
        ...(hostCode === ZCODE_PROVIDER_PROJECT_TOKEN_NETWORK_ERROR ? { hostCode } : {}),
      });
    }
  };
}
