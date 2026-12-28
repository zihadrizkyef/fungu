import { CONVERSATION_SELECTION_MAX_TEXT_LENGTH } from "@/lib/conversationSelectionReference.js";

/**
 * Link di isi pesan dirender sebagai `<button>` (URL web, file/path, mention gambar), sehingga
 * teksnya tidak bisa diblok dan popup komentar tidak pernah muncul. Akarnya dua lapis: gaya bawaan
 * Chromium tidak memulai seleksi dari dalam button, dan penjaga seleksi menolak ujung seleksi di
 * dalam button. Penanda ini membedakan link dari kontrol biasa; `select-text` membuka lapis pertama.
 */
export const SELECTABLE_LINK_ATTRIBUTE = "data-selectable-link";

export const selectableLinkProps = { [SELECTABLE_LINK_ATTRIBUTE]: "" };

/**
 * `click` tetap terkirim bila seret-untuk-blok dimulai dan dilepas di dalam link yang sama, jadi
 * link ikut terbuka. Aktivasi keyboard (`detail === 0`) tidak pernah berasal dari menyeret.
 */
export function isLinkClickFromTextSelection(event: {
  detail: number;
  currentTarget: Node;
}): boolean {
  if (event.detail === 0) return false;
  const selection = window.getSelection();
  return Boolean(
    selection && !selection.isCollapsed && selection.containsNode(event.currentTarget, true),
  );
}

export type ConversationSelectionGuardResult = "eligible" | "ineligible" | "single-limit";

const CONVERSATION_SELECTION_EXCLUDED_SELECTOR = [
  "button",
  "input",
  "textarea",
  "[role='button']",
  "[role='dialog']",
  "[data-v4-composer-dock]",
  "[data-conversation-selection-tooltip]",
].join(",");

export function hasExcludedConversationSelectionEndpoint(
  startElement: Element | null | undefined,
  endElement: Element | null | undefined,
): boolean {
  return isInsideExcludedControl(startElement) || isInsideExcludedControl(endElement);
}

/** Link berbentuk button adalah isi pesan, bukan kontrol: lewati, tetapi tetap periksa leluhurnya. */
function isInsideExcludedControl(element: Element | null | undefined): boolean {
  let control = element?.closest(CONVERSATION_SELECTION_EXCLUDED_SELECTOR);
  while (control?.hasAttribute(SELECTABLE_LINK_ATTRIBUTE)) {
    control = control.parentElement?.closest(CONVERSATION_SELECTION_EXCLUDED_SELECTOR);
  }
  return Boolean(control);
}

export function guardConversationSelectionCandidate(input: {
  enabled: boolean;
  sameRow: boolean;
  insideTimeline: boolean;
  excluded: boolean;
  sameSelectableRegion: boolean;
  supportedContent: boolean;
  text: string;
  hasLayout: boolean;
}): ConversationSelectionGuardResult {
  if (
    !input.enabled ||
    !input.sameRow ||
    !input.insideTimeline ||
    input.excluded ||
    !input.sameSelectableRegion ||
    !input.supportedContent ||
    !input.text ||
    !input.hasLayout
  ) {
    return "ineligible";
  }
  return input.text.length > CONVERSATION_SELECTION_MAX_TEXT_LENGTH ? "single-limit" : "eligible";
}
