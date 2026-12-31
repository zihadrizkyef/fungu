/**
 * Public contract of the Fungu ChatGPT UI (docs/fungu/chatgpt-sebagai-model.md, task C): the
 * Settings → Model card, the welcome dialog, the composer plan notice and the error action.
 */
import type { ChatGptErrorCode, ChatGptModel, ChatGptStatus } from "@zcode/shared/chatgpt";

export type ChatGptTone = "ready" | "attention" | "error" | "neutral";

export interface ChatGptLoginInput {
  /** Register another account (new client). */
  newAccount?: boolean;
  /** `prompt=consent`, only on an explicit user click. */
  consent?: boolean;
}

export interface ChatGptUiState {
  /** `chatgpt-service` exists only on the desktop local Host. */
  available: boolean;
  /** null = not checked yet. */
  status: ChatGptStatus | null;
  /** null = not loaded (not ready, or the catalog failed). Server order. */
  models: ChatGptModel[] | null;
  tone: ChatGptTone;
  checking: boolean;
  saving: boolean;
  loginPending: boolean;
  /** Why the last login or catalog read failed. */
  failure: ChatGptErrorCode | null;
  /** The last logout could not confirm the revocation with OpenAI. */
  revocationUnconfirmed: boolean;
  isModelVisible: (id: string) => boolean;
  setModelVisible: (id: string, visible: boolean) => Promise<void>;
  refresh: () => Promise<void>;
  /** Resolves true when the account ends up usable (`ready`). */
  login: (input?: ChatGptLoginInput) => Promise<boolean>;
  cancelLogin: () => void;
  logout: () => Promise<void>;
}
