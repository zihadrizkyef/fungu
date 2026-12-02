/**
 * `session/request_permission` from `opencode acp` becomes the same `PermissionRequested`
 * interaction the v4 dialog answers; the answer is sent back as the ACP outcome.
 *
 * opencode is started with an "ask for every edit and shell command" config (T0), so every such
 * tool call arrives here and Fungu decides by the session mode: auto-allow (guarded edits, full
 * access) or ask the user. Allow -> option `allow_once` (or `allow_always` when the user asked
 * to remember), deny -> `reject_once` (opencode then ends the turn as cancelled).
 */
import { OPENCODE_INTERACTION_PREFIX, opencodeAutoAllows, type OpencodePolicy } from "@zcode/shared/opencode";
import { SessionEventType, createToolCallId } from "@zcode/contracts";
import {
  isAllowAnswer,
  isRememberAnswer,
  type ExternalEngineInteractionAnswer,
} from "../external-engine/index.js";
import { registerOpencodeInteraction } from "./interactionBridge.js";
import {
  ensureToolStarted,
  mergeToolInfo,
  type OpencodeStreamPort,
} from "./opencodeStream.js";
import { readDiff, readLocations, readRawInput } from "./opencodeTools.js";
import type { OpencodeActiveTurn } from "./opencodeTurn.js";

export interface OpencodePermissionPort extends OpencodeStreamPort {
  /** Current session policy: decides auto-allow vs asking the user. */
  policy(): OpencodePolicy;
  /** Cancel handles for interactions still awaiting an answer; turn end invokes each. */
  readonly pendingInteractions: Set<() => void>;
  /** Pending approvals that can be answered automatically when the mode becomes full access. */
  readonly pendingApprovals: Map<string, () => void>;
}

/** ACP response to `session/request_permission`. */
export type AcpPermissionOutcome =
  | { outcome: { outcome: "selected"; optionId: string } }
  | { outcome: { outcome: "cancelled" } };

const CANCELLED: AcpPermissionOutcome = { outcome: { outcome: "cancelled" } };

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

function selected(optionId: string): AcpPermissionOutcome {
  return { outcome: { outcome: "selected", optionId } };
}

export function handlePermissionRequest(
  port: OpencodePermissionPort,
  getTurn: () => OpencodeActiveTurn | null,
  params: unknown,
): Promise<AcpPermissionOutcome> {
  const request = asRecord(params);
  const toolCall = asRecord(request.toolCall);
  const turn = getTurn();
  const callId = typeof toolCall.toolCallId === "string" ? toolCall.toolCallId : "";
  if (!turn || callId === "") return Promise.resolve(CANCELLED);

  const options = (Array.isArray(request.options) ? request.options : []).map(asRecord);
  const optionFor = (kind: string, fallback: string): string => {
    const found = options.find((option) => option.kind === kind);
    return typeof found?.optionId === "string" ? found.optionId : fallback;
  };

  // The permission message carries the richest view (diff, final input): merge it, then make
  // sure the tool row exists before the dialog refers to it.
  const { key, record } = mergeToolInfo(port, turn, callId, {
    ...(typeof toolCall.kind === "string" ? { kind: toolCall.kind } : {}),
    ...(typeof toolCall.title === "string" ? { title: toolCall.title } : {}),
    rawInput: readRawInput(toolCall.rawInput),
    locations: readLocations(toolCall.locations),
    diff: readDiff(toolCall.content),
  });
  ensureToolStarted(port, turn, key, record);

  const toolCallId = createToolCallId(key);
  const interactionId = `${OPENCODE_INTERACTION_PREFIX}${key}`;
  const kind = typeof toolCall.kind === "string" ? toolCall.kind : record.kind;

  if (opencodeAutoAllows(port.policy(), kind)) {
    port.emit(turn, SessionEventType.PermissionResolved, {
      requestId: interactionId,
      toolCallId,
      decision: "allow",
    });
    return Promise.resolve(selected(optionFor("allow_once", "once")));
  }

  return new Promise<AcpPermissionOutcome>((resolve) => {
    let release = (): void => {};
    const settle = (): void => {
      port.pendingInteractions.delete(cancel);
      port.pendingApprovals.delete(interactionId);
      release();
    };
    const allow = (remember: boolean): void => {
      settle();
      port.emit(turn, SessionEventType.PermissionResolved, {
        requestId: interactionId,
        toolCallId,
        decision: "allow",
      });
      resolve(
        selected(remember ? optionFor("allow_always", "always") : optionFor("allow_once", "once")),
      );
    };
    const deny = (reason: string): void => {
      settle();
      port.emit(turn, SessionEventType.PermissionDenied, {
        toolCallId,
        toolName: record.tool,
        reason,
      });
      resolve(selected(optionFor("reject_once", "reject")));
    };
    // Turn end / stop: the interaction is settled (PermissionDenied) so the projection drops the
    // dialog, and opencode is told the request was cancelled.
    const cancel = (): void => {
      settle();
      port.emit(turn, SessionEventType.PermissionDenied, {
        toolCallId,
        toolName: record.tool,
        reason: "Turn ended before approval",
      });
      resolve(CANCELLED);
    };
    release = registerOpencodeInteraction(interactionId, (answer: ExternalEngineInteractionAnswer) => {
      if (isAllowAnswer(answer)) allow(isRememberAnswer(answer));
      else deny(answer.freeText || "Denied by user");
    });
    port.pendingInteractions.add(cancel);
    // Switching the session to full access while the dialog is open approves it.
    port.pendingApprovals.set(interactionId, () => allow(false));
    port.emit(turn, SessionEventType.PermissionRequested, {
      requestId: interactionId,
      toolCallId,
      toolName: record.tool,
      riskLevel: "medium",
      reason: typeof toolCall.title === "string" && toolCall.title !== "" ? toolCall.title : record.tool,
      input: record.input,
    });
  });
}
