/**
 * Cross-engine context bridge for opencode (docs/fungu/opencode-subscription.md §7, generic
 * helpers in ../external-engine/catchUp.ts). opencode keeps its own history inside its session;
 * turns another engine answered since its last turn are prepended to the next prompt as one
 * `<conversation_catch_up>` block. Nothing new is stored.
 */
import type { MessageWithParts, SessionId, SessionStorePort } from "@zcode/contracts";
import {
  catchUpMessageText,
  formatCatchUpEntries,
  selectMessagesAfterOwn,
} from "../external-engine/index.js";
import { OPENCODE_AGENT_NAME } from "./opencodeSession.js";

const isOpencodeMessage = (message: MessageWithParts): boolean =>
  message.info.agent === OPENCODE_AGENT_NAME;

function entryLabel(message: MessageWithParts): string {
  const { info } = message;
  if (info.role === "user") return "User";
  if (isOpencodeMessage(message)) return "Assistant (opencode)";
  if (info.agent === "claude-cli") return "Assistant (Claude)";
  const model = [info.providerId, info.modelId].filter(Boolean).join("/");
  return model ? `Assistant (${model})` : "Assistant";
}

function format(messages: readonly MessageWithParts[]): string | undefined {
  return formatCatchUpEntries(
    messages.flatMap((message) => {
      const text = catchUpMessageText(message);
      return text ? [{ label: entryLabel(message), text }] : [];
    }),
  );
}

/**
 * Turns opencode has not seen: everything after its last own message, or the whole history when
 * `includeAll` (a failed `session/load` left opencode without its old context).
 */
export async function buildOpencodeCatchUp(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  includeAll = false,
): Promise<string | undefined> {
  if (!store) return undefined;
  const messages = await store.messages({ sessionID: sessionId });
  return format(selectMessagesAfterOwn(messages, (m) => !includeAll && isOpencodeMessage(m)));
}

/**
 * opencode turns the ZCode runtime has not seen: opencode messages after the last message of
 * any other engine, created after `runtimeSeenUntil` (older ones were hydrated on cold resume).
 */
export async function buildOpencodeRuntimeCatchUp(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  runtimeSeenUntil: number,
): Promise<string | undefined> {
  if (!store) return undefined;
  const messages = await store.messages({ sessionID: sessionId });
  return format(
    selectMessagesAfterOwn(messages, (m) => !isOpencodeMessage(m), runtimeSeenUntil, true),
  );
}
