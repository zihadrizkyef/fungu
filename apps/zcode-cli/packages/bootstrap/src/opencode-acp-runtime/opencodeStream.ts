/**
 * Maps ACP `session/update` notifications of `opencode acp` to SessionEvents: message/thought
 * chunks become text/reasoning segments. Pure mapping on top of the shared segment helper.
 *
 * TODO(T7): tool calls (`tool_call` / `tool_call_update`), the deferred `ToolCallScheduled` /
 * `ToolCallStarted` announcement, tool-result rows, and the `read`/`edit`/`write`/`execute`
 * normalization (v2.4.3 `rawInput.path` is relative) belong to T7. Until then tool updates are
 * ignored so the text/reasoning stream (T6) is never affected.
 */
import type { SessionEventType } from "@zcode/contracts";
import { appendSegmentDelta, closeSegments } from "../external-engine/index.js";
import type { OpencodeActiveTurn } from "./opencodeTurn.js";

export interface OpencodeStreamPort {
  emit(turn: OpencodeActiveTurn, type: SessionEventType, payload: unknown): void;
}

const emitter = (port: OpencodeStreamPort) => (
  turn: OpencodeActiveTurn,
  type: SessionEventType,
  payload: unknown,
): void => port.emit(turn, type, payload);

/** Ends the open text / reasoning parts before the turn closes. */
export function closeOpencodeSegments(port: OpencodeStreamPort, turn: OpencodeActiveTurn): void {
  closeSegments(emitter(port), turn);
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/** Handles one `session/update` of the running turn. Unknown update kinds are ignored. */
export function handleAcpUpdate(
  port: OpencodeStreamPort,
  turn: OpencodeActiveTurn,
  update: Record<string, unknown>,
): void {
  switch (update.sessionUpdate) {
    case "agent_message_chunk":
    case "agent_thought_chunk": {
      const content = asRecord(update.content);
      if (content.type !== "text" || typeof content.text !== "string") return;
      appendSegmentDelta(
        emitter(port),
        turn,
        update.sessionUpdate === "agent_message_chunk" ? "text" : "thinking",
        content.text,
      );
      return;
    }
    default:
      // TODO(T7): tool_call / tool_call_update. TODO(T8): request_permission is answered in
      // opencodeSession. Ignored by design (T0): session_info_update, usage_update,
      // available_commands_update, user_message_chunk (replay), plan.
      return;
  }
}
