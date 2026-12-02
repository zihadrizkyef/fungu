/**
 * Cross-engine context bridge (docs/claude-subscription.md §6).
 *
 * A chat can alternate between the Claude CLI process and the ZCode runtime. Each engine keeps
 * its own model history, so turns run by the other engine are invisible to it. Before a prompt
 * is admitted, the turns the target engine has not seen are read from the CLI session store and
 * prepended to the model input as one `<conversation_catch_up>` block. Nothing new is stored.
 */
import type { MessageWithParts, SessionId, SessionStorePort } from "@zcode/contracts";
import {
  catchUpMessageText,
  formatCatchUpEntries,
  selectMessagesAfterOwn,
} from "../external-engine/index.js";
import { CLAUDE_CLI_AGENT_NAME } from "./transcriptPersistence.js";

export type CatchUpTarget = "claude" | "runtime";

const isClaudeMessage = (message: MessageWithParts): boolean =>
  message.info.agent === CLAUDE_CLI_AGENT_NAME;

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
  return selectMessagesAfterOwn(
    messages,
    (message) => (target === "claude" ? isClaudeMessage(message) : !isClaudeMessage(message)),
    runtimeSeenUntil,
    target === "runtime",
  );
}

/** Formats unseen messages as one prompt prefix; `undefined` when there is nothing to add. */
export function formatCatchUp(messages: readonly MessageWithParts[]): string | undefined {
  return formatCatchUpEntries(
    messages.flatMap((message) => {
      const text = catchUpMessageText(message);
      return text ? [{ label: entryLabel(message), text }] : [];
    }),
  );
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
