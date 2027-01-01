/**
 * Public contract of the Fungu chatgpt domain module (docs/fungu/chatgpt-sebagai-model.md):
 * ChatGPT as a plain model provider via Sign in with ChatGPT. Pure types and constants. No token
 * ever appears in these types: tokens live only inside the Host `chatgpt-service`.
 */
export const CHATGPT_PROVIDER_ID = "chatgpt";
export const CHATGPT_API_BASE_URL = "https://api.openai.com/v1";
export const CHATGPT_USAGE_URL = "https://chatgpt.com/settings/usage";

/** Reasoning efforts the API accepts; other catalog values (`ultra`, `persistent`) are dropped. */
export const CHATGPT_EFFORTS = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;
export type ChatGptEffort = (typeof CHATGPT_EFFORTS)[number];

export type ChatGptErrorCode = `fungu.chatgpt.${
  | "loginRequired"
  | "sessionRevoked"
  | "planNotGranted"
  | "notEligible"
  | "quotaExhausted"
  | "unavailable"
  | "modelUnavailable"
  | "unsupported"
  | "streamInterrupted"
  | "desktopOnly"}`;

export interface ChatGptModel {
  id: string;
  displayName: string;
  description?: string;
  contextWindow: number;
  efforts: ChatGptEffort[];
  supportsImage: boolean;
}

export interface ChatGptStatus {
  state: "signed-out" | "ready" | "plan-not-granted" | "reauth-required" | "error";
  account?: { email?: string; name?: string };
  errorCode?: ChatGptErrorCode;
}

export interface IChatGptService {
  /** Current state from the token file. Never refreshes, never returns a token. */
  getStatus(): Promise<ChatGptStatus>;
  /**
   * Starts the loopback listener and returns the authorize URL for the caller to open in the
   * system browser. `newAccount` registers a new client; `consent` sends `prompt=consent` (only on
   * an explicit user click). A previous pending login is cancelled. The URL holds no token.
   */
  beginLogin(input?: {
    newAccount?: boolean;
    consent?: boolean;
  }): Promise<{ loginId: string; url: string }>;
  /**
   * Resolves when the login ends: the resulting status, the unchanged status on deny/cancel/timeout,
   * or `state: "error"` with `errorCode` when the exchange or validation failed.
   */
  waitForLogin(loginId: string): Promise<ChatGptStatus>;
  cancelLogin(loginId: string): Promise<void>;
  /** Deletes all local tokens, cancels any running login, then revokes. `remoteRevoked: false` = revocation not confirmed. */
  logout(): Promise<{ remoteRevoked: boolean }>;
  /** Models with `visibility: "list"`, server order, efforts filtered. Rejects when not usable. */
  listModels(): Promise<ChatGptModel[]>;
}
