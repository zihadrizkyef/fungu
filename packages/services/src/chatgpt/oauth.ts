/**
 * OAuth calls of chatgpt-service: PKCE, loopback callback, code exchange, refresh, revoke and ID
 * token verification (docs/fungu/chatgpt-sebagai-model.md §3). Nothing here logs: URLs, codes and
 * response bodies are secrets. Errors carry fixed codes only.
 */
import { createHash, createPublicKey, randomBytes, verify, type webcrypto } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { CHATGPT_API_BASE_URL } from "@zcode/shared/chatgpt";
import { z } from "zod";
import type { ChatGptTokens } from "./authStore.js";

const ISSUER = "https://auth.openai.com";
const AUTHORIZE_URL = `${ISSUER}/api/accounts/authorize`;
const TOKEN_URL = `${ISSUER}/api/accounts/oauth/token`;
const REVOKE_URL = `${ISSUER}/api/accounts/oauth/revoke`;
const JWKS_URL = `${ISSUER}/.well-known/jwks.json`;
const SCOPE = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
export const DIRECT_PLAN_SCOPE = "chatgpt.tokens.use.direct";
export const DYNAMIC_CLIENT_ID = "dynamic_agent_client";
const HTTP_TIMEOUT_MS = 20_000;
const REVOKE_TIMEOUT_MS = 8_000;
const REVOKE_RETRY_DELAYS_MS = [500, 1_500];
const TERMINAL_REFRESH_ERRORS = new Set([
  "invalid_grant",
  "invalid_refresh_token",
  "token_expired",
  "refresh_token_expired",
  "refresh_token_invalidated",
  "refresh_token_reused",
]);

export type FetchLike = typeof fetch;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().optional(),
  id_token: z.string().optional(),
  expires_in: z.number().positive(),
  earliest_refresh_at: z.number().optional(),
  scope: z.string().optional(),
});

export interface TokenGrant {
  tokens: ChatGptTokens;
  /** `undefined` when the response carried no `scope` (refresh keeps the old grant). */
  scopes?: string[];
}

export type TokenFailure = "terminal" | "invalid-client" | "temporary";
export type TokenResult = ({ ok: true } & TokenGrant) | { ok: false; failure: TokenFailure };

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function buildAuthorizeUrl(input: {
  clientId: string;
  hostId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  verifier: string;
  consent: boolean;
}): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: input.clientId,
    ...(input.clientId === DYNAMIC_CLIENT_ID ? { agent_name_hint: "Fungu" } : {}),
    ext_agent_host_id: input.hostId,
    response_type: "code",
    redirect_uri: input.redirectUri,
    scope: SCOPE,
    resource: CHATGPT_API_BASE_URL,
    state: input.state,
    nonce: input.nonce,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(input.verifier).digest("base64url"),
    ...(input.consent ? { prompt: "consent" } : {}),
  }).toString();
  return url.toString();
}

export interface LoopbackCallback {
  redirectUri: string;
  /** Callback query with the matching `state`; `null` when closed or timed out. */
  result: Promise<URLSearchParams | null>;
  close(): void;
}

export async function startLoopbackCallback(
  expectedState: string,
  timeoutMs: number,
): Promise<LoopbackCallback> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}/auth/callback`;
  let settle!: (query: URLSearchParams | null) => void;
  const result = new Promise<URLSearchParams | null>((resolve) => {
    settle = resolve;
  });
  let done = false;
  const finish = (query: URLSearchParams | null) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    server.close();
    settle(query);
  };
  const timer = setTimeout(() => finish(null), timeoutMs);
  timer.unref();
  server.on("request", (request, response) => {
    // 形如 "//[" 的请求路径会让 URL 解析抛错；处理器里抛出会让整个 Host 进程崩溃。
    const target = request.url ?? "/";
    const url = URL.canParse(target, redirectUri) ? new URL(target, redirectUri) : undefined;
    if (url?.pathname !== "/auth/callback") {
      response.writeHead(404).end();
      return;
    }
    // state 不匹配的请求可能来自本机任意网页，只拒绝它，不能让它终止正在进行的登录。
    if (done || url.searchParams.get("state") !== expectedState) {
      response.writeHead(400, { connection: "close" }).end("Invalid sign-in state.");
      return;
    }
    response
      .writeHead(200, { "content-type": "text/html; charset=utf-8", connection: "close" })
      .end("<!doctype html><p>You can close this tab and return to Fungu.</p>");
    finish(url.searchParams);
  });
  return { redirectUri, result, close: () => finish(null) };
}

async function postForm(
  fetchImpl: FetchLike,
  url: string,
  body: Record<string, string>,
  timeoutMs: number,
): Promise<Response> {
  return fetchImpl(url, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams(body).toString(),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** OAuth errors use `error` (string or `{code}`) and, for the real reason, `error_reason`. */
function errorCodesOf(body: unknown): string[] {
  const record = (body ?? {}) as { error?: unknown; error_reason?: unknown };
  const nested = (record.error as { code?: unknown } | null | undefined)?.code;
  return [record.error, record.error_reason, nested].filter(
    (code): code is string => typeof code === "string",
  );
}

async function requestTokens(
  fetchImpl: FetchLike,
  form: Record<string, string>,
  previous?: ChatGptTokens,
): Promise<TokenResult> {
  let status: number;
  let body: unknown;
  try {
    const response = await postForm(fetchImpl, TOKEN_URL, form, HTTP_TIMEOUT_MS);
    status = response.status;
    body = await response.json();
  } catch {
    return { ok: false, failure: "temporary" };
  }
  if (status !== 200) {
    if (status >= 500) return { ok: false, failure: "temporary" };
    const codes = errorCodesOf(body);
    if (codes.includes("invalid_client")) return { ok: false, failure: "invalid-client" };
    return {
      ok: false,
      failure: codes.some((code) => TERMINAL_REFRESH_ERRORS.has(code)) ? "terminal" : "temporary",
    };
  }
  const parsed = tokenResponseSchema.safeParse(body);
  if (!parsed.success) return { ok: false, failure: "temporary" };
  const data = parsed.data;
  return {
    ok: true,
    tokens: {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? previous?.refreshToken ?? "",
      idToken: data.id_token ?? previous?.idToken ?? "",
      expiresAt: Math.floor(Date.now() / 1000 + data.expires_in),
      ...(data.earliest_refresh_at === undefined
        ? {}
        : { earliestRefreshAt: data.earliest_refresh_at }),
    },
    ...(data.scope === undefined ? {} : { scopes: data.scope.split(" ").filter(Boolean) }),
  };
}

export function exchangeCode(
  fetchImpl: FetchLike,
  input: { clientId: string; code: string; verifier: string; redirectUri: string },
): Promise<TokenResult> {
  return requestTokens(fetchImpl, {
    grant_type: "authorization_code",
    client_id: input.clientId,
    code: input.code,
    code_verifier: input.verifier,
    redirect_uri: input.redirectUri,
    resource: CHATGPT_API_BASE_URL,
  });
}

export function refreshTokens(
  fetchImpl: FetchLike,
  input: { clientId: string; previous: ChatGptTokens },
): Promise<TokenResult> {
  return requestTokens(
    fetchImpl,
    {
      grant_type: "refresh_token",
      client_id: input.clientId,
      refresh_token: input.previous.refreshToken,
      resource: CHATGPT_API_BASE_URL,
    },
    input.previous,
  );
}

/** `true` when the server confirmed the revocation. Network and 5xx failures are retried. */
export async function revokeRefreshToken(
  fetchImpl: FetchLike,
  input: { clientId: string; refreshToken: string },
): Promise<boolean> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await postForm(
        fetchImpl,
        REVOKE_URL,
        {
          token: input.refreshToken,
          token_type_hint: "refresh_token",
          client_id: input.clientId,
        },
        REVOKE_TIMEOUT_MS,
      );
      if (response.status === 200) return true;
      if (response.status < 500) return false;
    } catch {
      /* 网络错误按可重试处理。 */
    }
    const delay = REVOKE_RETRY_DELAYS_MS[attempt];
    if (delay === undefined) return false;
    await sleep(delay);
  }
}

const jwtHeaderSchema = z.object({ alg: z.literal("RS256"), kid: z.string() });
const idClaimsSchema = z.object({
  iss: z.literal(ISSUER),
  sub: z.string().min(1),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number(),
  nonce: z.string(),
  email: z.string().optional(),
  name: z.string().optional(),
});

function decodeJwtPart(part: string): unknown {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

export interface IdTokenIdentity {
  issuer: string;
  subject: string;
  email?: string;
  name?: string;
}

/** Throws a message without any token content when the ID token is not acceptable. */
export async function verifyIdToken(
  fetchImpl: FetchLike,
  idToken: string,
  expected: { clientId: string; nonce: string },
): Promise<IdTokenIdentity> {
  const reject = () => new Error("ID token verification failed");
  const [header, payload, signature, extra] = idToken.split(".");
  if (!header || !payload || !signature || extra !== undefined) throw reject();
  let kid: string;
  let claims: z.infer<typeof idClaimsSchema>;
  try {
    kid = jwtHeaderSchema.parse(decodeJwtPart(header)).kid;
    claims = idClaimsSchema.parse(decodeJwtPart(payload));
  } catch {
    throw reject();
  }
  const response = await fetchImpl(JWKS_URL, { signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });
  if (!response.ok) throw reject();
  const jwks = (await response.json()) as { keys?: (webcrypto.JsonWebKey & { kid?: string })[] };
  const jwk = jwks.keys?.find((key) => key.kid === kid);
  const valid =
    jwk !== undefined &&
    verify(
      "RSA-SHA256",
      Buffer.from(`${header}.${payload}`),
      createPublicKey({ key: jwk, format: "jwk" }),
      Buffer.from(signature, "base64url"),
    );
  if (
    !valid ||
    ![claims.aud].flat().includes(expected.clientId) ||
    claims.exp <= Date.now() / 1000 ||
    claims.nonce !== expected.nonce
  ) {
    throw reject();
  }
  return {
    issuer: claims.iss,
    subject: claims.sub,
    ...(claims.email ? { email: claims.email } : {}),
    ...(claims.name ? { name: claims.name } : {}),
  };
}
