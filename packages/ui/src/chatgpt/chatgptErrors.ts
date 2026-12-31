/** Kode galat ChatGPT di UI (docs/fungu/chatgpt-sebagai-model.md §5). Fungsi murni. */
import type { ChatGptErrorCode } from "@zcode/shared/chatgpt";

const PREFIX = "fungu.chatgpt.";
const KNOWN = new Set<string>([
  "loginRequired",
  "sessionRevoked",
  "planNotGranted",
  "notEligible",
  "quotaExhausted",
  "unavailable",
  "modelUnavailable",
  "unsupported",
  "streamInterrupted",
  "desktopOnly",
]);

function asCode(value: string | null | undefined): ChatGptErrorCode | null {
  return value?.startsWith(PREFIX) && KNOWN.has(value.slice(PREFIX.length))
    ? (value as ChatGptErrorCode)
    : null;
}

/** Kode bisa ada di `code` atau di `attribution.providerErrorCode`. */
export function getChatGptErrorCode(
  error: { code?: string; attribution?: { providerErrorCode?: string } | null } | null | undefined,
): ChatGptErrorCode | null {
  return asCode(error?.code) ?? asCode(error?.attribution?.providerErrorCode);
}

export function chatGptErrorMessageId(code: ChatGptErrorCode): string {
  return `chat.error.chatgpt.${code.slice(PREFIX.length)}`;
}

/**
 * Teks banner. Untuk `unsupported` dan `streamInterrupted` pesan asli upstream dipakai bila ada;
 * kegagalan dari Host hanya membawa string kode, jadi dipetakan lewat i18n.
 */
export function formatChatGptErrorMessage(
  code: ChatGptErrorCode,
  rawMessage: string,
  formatMessage: (descriptor: { id: string }) => string,
): string {
  const keepOriginal =
    (code === "fungu.chatgpt.unsupported" || code === "fungu.chatgpt.streamInterrupted") &&
    rawMessage.trim().length > 0 &&
    !rawMessage.startsWith(PREFIX);
  return keepOriginal ? rawMessage : formatMessage({ id: chatGptErrorMessageId(code) });
}
