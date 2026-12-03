/**
 * Cross-engine context bridge, generic half (docs/claude-subscription.md section 6).
 *
 * A chat can alternate between external engines and the ZCode runtime. Each keeps its own model
 * history, so turns run by another engine are invisible to it. The turns an engine has not seen
 * are read from the CLI session store and prepended to the model input as one
 * `<conversation_catch_up>` block. Nothing new is stored. Which messages count as "own" is the
 * caller's decision (`isOwn`), so the same code serves Claude, opencode and the runtime.
 */
import type { MessageWithParts } from "@zcode/contracts";
import { externalEngineLabelForAgent } from "./registry.js";

const MAX_CATCH_UP_MESSAGES = 40;
const MAX_CATCH_UP_CHARS = 24_000;
const TRUNCATED_MARKER = "(older history truncated)";

export interface CatchUpEntry {
  label: string;
  text: string;
}

/** Real user prompts and assistant answers that the UI shows; synthetic/hidden messages are skipped. */
export function isConversationMessage(message: MessageWithParts): boolean {
  const { info } = message;
  const semantics = info.semantics;
  if (semantics) {
    if (semantics.uiVisibility !== "visible") return false;
    if (info.role === "user" && semantics.origin !== "real_user") return false;
    return true;
  }
  return !(info.role === "user" && info.synthetic === true);
}

export function catchUpMessageText(message: MessageWithParts): string {
  return message.parts
    .flatMap((part) => (part.type === "text" && !part.synthetic && !part.ignored ? [part.text] : []))
    .join("\n")
    .trim();
}

/**
 * Label satu pesan di blok catch-up. Giliran mesin luar mana pun memakai label dari registry
 * (`Assistant (Claude)`, `Assistant (opencode)`), sisanya `Assistant (<provider/model>)`.
 */
export function catchUpLabel(message: MessageWithParts): string {
  const { info } = message;
  if (info.role === "user") return "User";
  const engineLabel = externalEngineLabelForAgent(info.agent);
  if (engineLabel) return `Assistant (${engineLabel})`;
  const model = [info.providerId, info.modelId].filter(Boolean).join("/");
  return model ? `Assistant (${model})` : "Assistant";
}

/**
 * Messages the target has not seen, oldest first: conversation messages after the last one that
 * `isOwn`, created after `seenUntil` (older ones were already hydrated into the target).
 */
export function selectMessagesAfterOwn(
  messages: readonly MessageWithParts[],
  isOwn: (message: MessageWithParts) => boolean,
  seenUntil = 0,
  filterByTime = false,
): MessageWithParts[] {
  const conversation = messages.filter(isConversationMessage);
  let lastOwn = -1;
  for (let index = conversation.length - 1; index >= 0; index -= 1) {
    if (isOwn(conversation[index]!)) {
      lastOwn = index;
      break;
    }
  }
  return conversation
    .slice(lastOwn + 1)
    .filter((message) => !filterByTime || message.info.time.created > seenUntil);
}

/** Formats entries as one prompt prefix; `undefined` when there is nothing to add. */
export function formatCatchUpEntries(entries: readonly CatchUpEntry[]): string | undefined {
  if (entries.length === 0) return undefined;
  const kept: string[] = [];
  let size = 0;
  let truncated = entries.length > MAX_CATCH_UP_MESSAGES;
  for (const entry of entries.slice(-MAX_CATCH_UP_MESSAGES).reverse()) {
    const block = `[${entry.label}]\n${entry.text}`;
    if (size + block.length > MAX_CATCH_UP_CHARS) {
      truncated = true;
      break;
    }
    kept.unshift(block);
    size += block.length;
  }
  if (kept.length === 0) return undefined;
  if (truncated) kept.unshift(TRUNCATED_MARKER);

  return [
    "<conversation_catch_up>",
    "The turns below are part of this same conversation. They were answered by another model " +
      "while you were not active, so you have not seen them yet. Treat them as earlier history " +
      "and keep their facts in mind; do not mention this block unless asked.",
    "",
    kept.join("\n\n"),
    "</conversation_catch_up>",
    "",
    "",
  ].join("\n");
}
