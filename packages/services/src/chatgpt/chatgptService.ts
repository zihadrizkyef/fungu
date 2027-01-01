/**
 * chatgpt-service: the only owner of the Sign in with ChatGPT tokens
 * (docs/fungu/chatgpt-sebagai-model.md §2-3).
 */
import { randomUUID } from "node:crypto";
import { CHATGPT_PROVIDER_ID, type ChatGptErrorCode } from "@zcode/shared/chatgpt";
import type { CredentialCipher } from "@zcode/shared/credential-security";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { HostRequestAuthResolver } from "#src/zcode-agent/zcodeAgent.js";
import {
  activeAccount,
  createChatGptAuthStore,
  emptyAuthFile,
  type ChatGptAccountRecord,
  type ChatGptAuthFile,
  type ChatGptAuthRead,
} from "./authStore.js";
import { fetchChatGptModels } from "./catalog.js";
import type { ChatGptStatus, IChatGptService } from "./contract.js";
import {
  buildAuthorizeUrl,
  DIRECT_PLAN_SCOPE,
  DYNAMIC_CLIENT_ID,
  exchangeCode,
  randomToken,
  refreshTokens,
  revokeRefreshToken,
  sha256Hex,
  startLoopbackCallback,
  verifyIdToken,
  type FetchLike,
  type LoopbackCallback,
} from "./oauth.js";

const logger = createServiceLogger("chatgpt");
const LOGIN_TIMEOUT_MS = 5 * 60_000;
const REFRESH_LEAD_SECONDS = 360;

export interface ChatGptServiceDeps {
  /** `<getAppConfigDir()>/chatgpt-auth.json`; resolved per access (data root may move). */
  resolveFilePath: () => string;
  cipher: CredentialCipher;
  /** Host proxy-aware fetch. */
  fetch: FetchLike;
}

export interface ChatGptHost {
  /** RPC surface: exactly the interface methods, never a token. */
  service: IChatGptService;
  /** Host-only: access token for one model request. Never register as an RPC channel. */
  requestAuthResolver: HostRequestAuthResolver;
}

type AccessTokenResult =
  | { ok: true; accessToken: string }
  | { ok: false; errorCode: ChatGptErrorCode };

interface PendingLogin {
  loginId: string;
  callback: LoopbackCallback;
  /** 取消标记：回调之后的换码不受关闭监听影响，保存前必须检查。 */
  abort: AbortController;
  done: Promise<ChatGptStatus>;
}

function transientError(): Error {
  return Object.assign(new Error("fungu.chatgpt.unavailable"), { transient: true });
}

const fail = (errorCode: ChatGptErrorCode): AccessTokenResult => ({ ok: false, errorCode });

function accountView(account: ChatGptAccountRecord): NonNullable<ChatGptStatus["account"]> {
  return {
    ...(account.email ? { email: account.email } : {}),
    ...(account.name ? { name: account.name } : {}),
  };
}

export function createChatGptService(deps: ChatGptServiceDeps): ChatGptHost {
  const store = createChatGptAuthStore(deps);
  let pendingLogin: PendingLogin | undefined;
  /** Issued client of a registration whose code exchange failed, reused by the next attempt. */
  let retryClientId: string | undefined;
  /** Rotated tokens could not be saved: shown until a later write succeeds. */
  let persistFailed = false;

  function statusOf(read: ChatGptAuthRead): ChatGptStatus {
    const account = activeAccount(read);
    if (!account) return { state: "signed-out" };
    const view = accountView(account);
    if (account.reauthRequired) {
      return {
        state: "reauth-required",
        account: view,
        errorCode: "fungu.chatgpt.sessionRevoked",
      };
    }
    if (!account.tokens) return { state: "signed-out" };
    if (!account.scopes.includes(DIRECT_PLAN_SCOPE)) {
      return {
        state: "plan-not-granted",
        account: view,
        errorCode: "fungu.chatgpt.planNotGranted",
      };
    }
    if (persistFailed) {
      return { state: "error", account: view, errorCode: "fungu.chatgpt.unavailable" };
    }
    return { state: "ready", account: view };
  }

  async function getStatus(): Promise<ChatGptStatus> {
    try {
      return statusOf(await store.read());
    } catch {
      return { state: "error", errorCode: "fungu.chatgpt.unavailable" };
    }
  }

  /** Must run inside the store lock. */
  async function accessTokenLocked(
    read: ChatGptAuthRead,
    write: (file: ChatGptAuthFile) => Promise<void>,
    rejectedFingerprint: string | undefined,
  ): Promise<AccessTokenResult> {
    const account = activeAccount(read);
    if (account?.reauthRequired) return fail("fungu.chatgpt.sessionRevoked");
    if (read.kind !== "ok" || !account?.tokens) return fail("fungu.chatgpt.loginRequired");
    if (!account.scopes.includes(DIRECT_PLAN_SCOPE)) return fail("fungu.chatgpt.planNotGranted");

    const tokens = account.tokens;
    const now = Date.now() / 1000;
    const rejected =
      rejectedFingerprint !== undefined && rejectedFingerprint === sha256Hex(tokens.accessToken);
    const due = now >= (tokens.earliestRefreshAt ?? tokens.expiresAt - REFRESH_LEAD_SECONDS);
    if (!due && !rejected) return { ok: true, accessToken: tokens.accessToken };

    const save = (next: ChatGptAccountRecord) =>
      write({ ...read.file, accounts: { ...read.file.accounts, [next.clientId]: next } });
    const endSession = async (): Promise<AccessTokenResult> => {
      const { tokens: _dropped, ...rest } = account;
      await save({ ...rest, reauthRequired: true });
      logger.warn(undefined, "ChatGPT session ended by the server");
      return fail("fungu.chatgpt.sessionRevoked");
    };
    if (!tokens.refreshToken) return endSession();

    const result = await refreshTokens(deps.fetch, {
      clientId: account.clientId,
      previous: tokens,
    });
    if (!result.ok) {
      if (result.failure === "terminal") return endSession();
      logger.warn(undefined, "ChatGPT token refresh failed", { failure: result.failure });
      if (!rejected && now < tokens.expiresAt) {
        return { ok: true, accessToken: tokens.accessToken };
      }
      if (result.failure === "invalid-client") return fail("fungu.chatgpt.unsupported");
      throw transientError();
    }

    const next: ChatGptAccountRecord = {
      ...account,
      scopes: result.scopes ?? account.scopes,
      savedAt: new Date().toISOString(),
      tokens: result.tokens,
    };
    // 服务器已轮换刷新令牌：写盘失败时再试一次，仍失败也要把新访问令牌用于本次请求。
    try {
      await save(next).catch(() => save(next));
      persistFailed = false;
    } catch {
      persistFailed = true;
      logger.error(undefined, "ChatGPT rotated tokens could not be saved");
    }
    if (!next.scopes.includes(DIRECT_PLAN_SCOPE)) return fail("fungu.chatgpt.planNotGranted");
    return { ok: true, accessToken: result.tokens.accessToken };
  }

  async function accessToken(rejectedFingerprint?: string): Promise<AccessTokenResult> {
    try {
      return await store.locked((read, write) =>
        accessTokenLocked(read, write, rejectedFingerprint),
      );
    } catch (error) {
      if ((error as { transient?: unknown }).transient === true) throw error;
      // 锁超时、系统密钥库暂不可用等都不代表会话失效，按可重试处理。
      logger.warn(undefined, "ChatGPT token store is unavailable", {
        code: (error as { code?: unknown }).code,
      });
      throw transientError();
    }
  }

  async function completeLogin(input: {
    callback: LoopbackCallback;
    requestedClientId: string;
    expectedSubject: string | undefined;
    nonce: string;
    verifier: string;
    startedFrom: ChatGptAuthFile;
    cancelled: AbortSignal;
  }): Promise<ChatGptStatus> {
    const query = await input.callback.result;
    if (!query || query.get("error")) return getStatus();
    const failed = (errorCode: ChatGptErrorCode, step: string): ChatGptStatus => {
      logger.warn(undefined, "ChatGPT sign-in failed", { step });
      return { state: "error", errorCode };
    };
    const dynamic = input.requestedClientId === DYNAMIC_CLIENT_ID;
    const returnedClientId = query.get("client_id");
    const issuer = query.get("iss");
    const code = query.get("code");
    const clientId = dynamic ? returnedClientId : input.requestedClientId;
    if (
      !code ||
      !clientId ||
      clientId === DYNAMIC_CLIENT_ID ||
      (returnedClientId && returnedClientId !== clientId) ||
      (issuer && issuer !== "https://auth.openai.com")
    ) {
      return failed("fungu.chatgpt.loginRequired", "callback");
    }
    const grant = await exchangeCode(deps.fetch, {
      clientId,
      code,
      verifier: input.verifier,
      redirectUri: input.callback.redirectUri,
    });
    if (!grant.ok) {
      if (dynamic) retryClientId = clientId;
      return failed(
        grant.failure === "temporary" ? "fungu.chatgpt.unavailable" : "fungu.chatgpt.loginRequired",
        "code-exchange",
      );
    }
    let identity: Awaited<ReturnType<typeof verifyIdToken>>;
    try {
      identity = await verifyIdToken(deps.fetch, grant.tokens.idToken, {
        clientId,
        nonce: input.nonce,
      });
    } catch {
      return failed("fungu.chatgpt.loginRequired", "id-token");
    }
    if (input.expectedSubject && identity.subject !== input.expectedSubject) {
      return failed("fungu.chatgpt.loginRequired", "account-mismatch");
    }
    const record: ChatGptAccountRecord = {
      clientId,
      ...identity,
      scopes: grant.scopes ?? [],
      savedAt: new Date().toISOString(),
      tokens: grant.tokens,
    };
    let saved: boolean;
    try {
      saved = await store.locked(async (read, write) => {
        // 登录期间任何进程执行过登出（signOutId 变化），或文件已丢失/损坏：结果作废，不得写回。
        // 换码可能在登出之后才返回，只靠关闭本进程的回调监听拦不住。
        // 用户在回调之后点取消、或又发起了新的登录时同样作废。
        if (
          input.cancelled.aborted ||
          read.kind !== "ok" ||
          read.file.hostId !== input.startedFrom.hostId ||
          read.file.signOutId !== input.startedFrom.signOutId
        ) {
          return false;
        }
        await write({
          ...read.file,
          activeClientId: clientId,
          accounts: { ...read.file.accounts, [clientId]: record },
        });
        return true;
      });
    } catch {
      return failed("fungu.chatgpt.unavailable", "save");
    }
    if (!saved) {
      // 已签发但不会保存的令牌在锁外撤销。
      const remoteRevoked = await revokeRefreshToken(deps.fetch, {
        clientId,
        refreshToken: grant.tokens.refreshToken,
      });
      logger.info(undefined, "ChatGPT sign-in discarded after cancel or sign-out", {
        remoteRevoked,
      });
      return getStatus();
    }
    retryClientId = undefined;
    persistFailed = false;
    logger.info(undefined, "ChatGPT sign-in completed", {
      planGranted: record.scopes.includes(DIRECT_PLAN_SCOPE),
    });
    return getStatus();
  }

  function stopPendingLogin(): void {
    pendingLogin?.abort.abort();
    pendingLogin?.callback.close();
    pendingLogin = undefined;
  }

  const service: IChatGptService = {
    getStatus,
    async beginLogin(input) {
      stopPendingLogin();
      // hostId 必须在第一次授权前落盘；损坏文件在这里先备份再重建。
      const file = await store.locked(async (read, write) => {
        if (read.kind === "ok") return read.file;
        const created = emptyAuthFile();
        await write(created);
        return created;
      });
      const saved = input?.newAccount ? undefined : activeAccount({ kind: "ok", file });
      const requestedClientId =
        saved?.clientId ?? (input?.newAccount ? undefined : retryClientId) ?? DYNAMIC_CLIENT_ID;
      const state = randomToken();
      const nonce = randomToken();
      const verifier = randomToken(48);
      const callback = await startLoopbackCallback(state, LOGIN_TIMEOUT_MS);
      const loginId = randomUUID();
      const abort = new AbortController();
      pendingLogin = {
        loginId,
        callback,
        abort,
        done: completeLogin({
          callback,
          requestedClientId,
          expectedSubject: saved?.subject,
          nonce,
          verifier,
          startedFrom: file,
          cancelled: abort.signal,
        }).catch((): ChatGptStatus => ({ state: "error", errorCode: "fungu.chatgpt.unavailable" })),
      };
      return {
        loginId,
        url: buildAuthorizeUrl({
          clientId: requestedClientId,
          hostId: file.hostId,
          redirectUri: callback.redirectUri,
          state,
          nonce,
          verifier,
          consent: input?.consent === true,
        }),
      };
    },
    async waitForLogin(loginId) {
      return pendingLogin?.loginId === loginId ? pendingLogin.done : getStatus();
    },
    async cancelLogin(loginId) {
      // 保留 pendingLogin：随后到达的 waitForLogin 仍能拿到本次结果。
      if (pendingLogin?.loginId !== loginId) return;
      pendingLogin.abort.abort();
      pendingLogin.callback.close();
    },
    async logout() {
      stopPendingLogin();
      retryClientId = undefined;
      // 锁内只取出并删除令牌，撤销请求放到锁外：单个账号的撤销重试可达约 26 秒，
      // 持锁联网会让其他请求在 30 秒锁超时后失败。
      const removed = await store.locked(async (read, write) => {
        if (read.kind !== "ok") return { readable: read.kind === "missing", grants: [] };
        const grants: { clientId: string; refreshToken: string }[] = [];
        const accounts: ChatGptAuthFile["accounts"] = {};
        for (const [id, account] of Object.entries(read.file.accounts)) {
          const { tokens, reauthRequired: _cleared, ...rest } = account;
          accounts[id] = rest;
          if (tokens?.refreshToken) {
            grants.push({ clientId: account.clientId, refreshToken: tokens.refreshToken });
          }
        }
        await write({ ...read.file, signOutId: randomUUID(), accounts });
        persistFailed = false;
        return { readable: true, grants };
      });
      const revoked = await Promise.all(
        removed.grants.map((grant) => revokeRefreshToken(deps.fetch, grant)),
      );
      const remoteRevoked = removed.readable && revoked.every(Boolean);
      logger.info(undefined, "ChatGPT signed out", { remoteRevoked });
      return { remoteRevoked };
    },
    async listModels() {
      const access = await accessToken();
      if (!access.ok) throw new Error(access.errorCode);
      return fetchChatGptModels(deps.fetch, access.accessToken);
    },
  };

  const requestAuthResolver: HostRequestAuthResolver = {
    handles: (providerId) => providerId === CHATGPT_PROVIDER_ID,
    async resolve({ rejectedTokenFingerprint }) {
      const access = await accessToken(rejectedTokenFingerprint);
      return access.ok
        ? { headersApplied: true, requestAuth: { apiKey: access.accessToken } }
        : { headersApplied: false, errorMessage: access.errorCode };
    },
  };

  return { service, requestAuthResolver };
}
