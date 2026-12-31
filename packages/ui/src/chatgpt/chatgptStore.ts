/**
 * Satu-satunya salinan UI dari status akun dan katalog ChatGPT (pemilik aslinya Host). Dibaca
 * kartu Pengaturan, composer, dialog sambutan, dan banner galat; ditulis hanya lewat aksi di sini.
 */
import { create } from "zustand";
import type {
  ChatGptErrorCode,
  ChatGptModel,
  ChatGptStatus,
  IChatGptService,
} from "@zcode/shared/chatgpt";
import { logger } from "@/logger.js";
import type { ChatGptLoginInput } from "./contract.js";
import { getChatGptErrorCode } from "./chatgptErrors.js";

interface ChatGptStore {
  status: ChatGptStatus | null;
  models: ChatGptModel[] | null;
  checking: boolean;
  loginPending: boolean;
  /** Dua sumber terpisah: refresh saat jendela fokus tidak boleh menghapus galat login. */
  loginFailure: ChatGptErrorCode | null;
  catalogFailure: ChatGptErrorCode | null;
  revocationUnconfirmed: boolean;
}

export const useChatGptStore = create<ChatGptStore>()(() => ({
  status: null,
  models: null,
  checking: false,
  loginPending: false,
  loginFailure: null,
  catalogFailure: null,
  revocationUnconfirmed: false,
}));

const set = useChatGptStore.setState;
let inflight: Promise<void> | null = null;
/** Maju pada setiap login/batal/logout supaya jawaban lama diabaikan. */
let generation = 0;
let pendingLoginId: string | null = null;

async function load(service: IChatGptService): Promise<void> {
  const run = generation;
  let status = await service.getStatus();
  let models: ChatGptModel[] | null = null;
  let failure: ChatGptErrorCode | null = null;
  if (status.state === "ready") {
    try {
      models = await service.listModels();
    } catch (cause) {
      failure =
        getChatGptErrorCode({ code: cause instanceof Error ? cause.message : undefined }) ??
        "fungu.chatgpt.unavailable";
      // 读目录时可能才发现会话已失效，重新读一次状态。
      status = await service.getStatus();
    }
  }
  if (run !== generation) return;
  // 目录暂时读不到时保留上一份，避免模型名和勾选列表闪空。
  set((state) => ({
    status,
    models: status.state === "ready" ? (models ?? state.models) : null,
    catalogFailure: failure,
  }));
}

/** Membaca ulang status dan katalog; panggilan bersamaan digabung. */
export function refreshChatGpt(service: IChatGptService): Promise<void> {
  inflight ??= (async () => {
    set({ checking: true });
    try {
      await load(service);
    } catch (cause) {
      logger.warn("[chatgpt] status check failed", { error: String(cause) });
    } finally {
      inflight = null;
      set({ checking: false });
    }
  })();
  return inflight;
}

export async function loginChatGpt(
  service: IChatGptService,
  openUrl: (url: string) => void,
  input?: ChatGptLoginInput,
): Promise<boolean> {
  if (useChatGptStore.getState().loginPending) return false;
  const run = ++generation;
  set({ loginPending: true, loginFailure: null, revocationUnconfirmed: false });
  try {
    const begun = await service.beginLogin(input);
    if (run !== generation) {
      await service.cancelLogin(begun.loginId);
      return false;
    }
    pendingLoginId = begun.loginId;
    // URL authorize sengaja tidak di-log.
    openUrl(begun.url);
    const result = await service.waitForLogin(begun.loginId);
    if (run !== generation) return false;
    await (inflight ?? Promise.resolve());
    await refreshChatGpt(service);
    if (result.state === "error")
      set({ loginFailure: result.errorCode ?? "fungu.chatgpt.unavailable" });
    return result.state === "ready";
  } catch {
    // Tanpa detail: galat bisa memuat URL authorize.
    logger.warn("[chatgpt] sign-in failed");
    if (run === generation) set({ loginFailure: "fungu.chatgpt.unavailable" });
    return false;
  } finally {
    if (run === generation) {
      pendingLoginId = null;
      set({ loginPending: false });
    }
  }
}

export function cancelChatGptLogin(service: IChatGptService): void {
  generation += 1;
  const loginId = pendingLoginId;
  pendingLoginId = null;
  set({ loginPending: false });
  if (!loginId) return;
  void service.cancelLogin(loginId).catch((cause: unknown) => {
    logger.warn("[chatgpt] cancel sign-in failed", { error: String(cause) });
  });
}

export async function logoutChatGpt(service: IChatGptService): Promise<void> {
  cancelChatGptLogin(service);
  try {
    const { remoteRevoked } = await service.logout();
    set({ revocationUnconfirmed: !remoteRevoked, models: null, loginFailure: null });
  } catch (cause) {
    logger.warn("[chatgpt] sign-out failed", { error: String(cause) });
    set({ loginFailure: "fungu.chatgpt.unavailable" });
  }
  await (inflight ?? Promise.resolve());
  await refreshChatGpt(service);
}
