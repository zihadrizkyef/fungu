/**
 * Cross-engine context bridge (docs/claude-subscription.md §6).
 *
 * A chat can alternate between the Claude CLI process and the ZCode runtime. Each engine keeps
 * its own model history, so turns run by the other engine are invisible to it. Before a prompt
 * is admitted, the turns the target engine has not seen are read from the CLI session store and
 * prepended to the model input as one `<conversation_catch_up>` block. Nothing new is stored.
 */
import type { MessageWithParts, SessionId, SessionStorePort } from "@zcode/contracts";
import { CLAUDE_CLI_AGENT_NAME } from "./transcriptPersistence.js";

const MAX_CATCH_UP_MESSAGES = 40;
const MAX_CATCH_UP_CHARS = 24_000;
const TRUNCATED_MARKER = "(older history truncated)";

export type CatchUpTarget = "claude" | "runtime";

interface CatchUpEntry {
  label: string;
  text: string;
}

const isClaudeMessage = (message: MessageWithParts): boolean =>
  message.info.agent === CLAUDE_CLI_AGENT_NAME;

/** Real user prompts and assistant answers that the UI shows; synthetic/hidden messages are skipped. */
function isConversationMessage(message: MessageWithParts): boolean {
  const { info } = message;
  const semantics = info.semantics;
  if (semantics) {
    if (semantics.uiVisibility !== "visible") return false;
    if (info.role === "user" && semantics.origin !== "real_user") return false;
    return true;
  }
  return !(info.role === "user" && info.synthetic === true);
}

function messageText(message: MessageWithParts): string {
  return message.parts
    .flatMap((part) => part.type === "text" && !part.synthetic && !part.ignored ? [part.text] : [],)
    .join("\n")
    .trim();
}

function entryLabel(message: MessageWithParts): string {
  const { info } = message;
  if (info.role === "user") return "User";
  if (isClaudeMessage(message)) return "Assistant (Claude)";
  const model = [info.providerId, info.modelId].filter(Boolean).join("/");
  return model ? `Assistant (${model})` : "Assistant";
}

/**
 * Messages the target engine has not seen, oldest first.
 * - claude: non-Claude messages after the last Claude message (all history when there is none).
 * - runtime: Claude messages after the last non-Claude message, created after `runtimeSeenUntil`
 *   (older ones were hydrated into the runtime on cold resume).
 */
export function selectUnseenMessages(
  messages: readonly MessageWithParts[],
  target: CatchUpTarget,
  runtimeSeenUntil = 0,
): MessageWithParts[] {
  const conversation = messages.filter(isConversationMessage);
  const fromOwnEngine = (message: MessageWithParts): boolean =>
    target === "claude" ? isClaudeMessage(message) : !isClaudeMessage(message);
  let lastOwn = -1;
  for (let index = conversation.length - 1; index >= 0; index -= 1) {
    if (fromOwnEngine(conversation[index]!)) {
      lastOwn = index;
      break;
    }
  }
  return conversation
    .slice(lastOwn + 1)
    .filter((message) => target === "claude" || message.info.time.created > runtimeSeenUntil);
}

/** Formats unseen messages as one prompt prefix; `undefined` when there is nothing to add. */
export function formatCatchUp(messages: readonly MessageWithParts[]): string | undefined {
  const entries: CatchUpEntry[] = messages.flatMap((message) => {
    const text = messageText(message);
    return text ? [{ label: entryLabel(message), text }] : [];
  });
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

export async function buildCatchUp(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  target: CatchUpTarget,
  runtimeSeenUntil = 0,
): Promise<string | undefined> {
  if (!store) return undefined;
  const messages = await store.messages({ sessionID: sessionId });
  return formatCatchUp(selectUnseenMessages(messages, target, runtimeSeenUntil));
}
