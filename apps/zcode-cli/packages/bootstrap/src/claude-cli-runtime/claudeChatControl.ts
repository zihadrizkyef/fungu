/**
 * Permission control requests from the `claude` process (`--permission-prompt-tool stdio`):
 * `can_use_tool` becomes the same `PermissionRequested` interaction the v4 dialog answers,
 * and the UI answer is written back as a `control_response` allow/deny line.
 */
import {
  CLAUDE_INTERACTION_PREFIX,
  claudeControlErrorLine,
  claudePermissionResponseLine,
} from "@zcode/shared/claude-cli";
import { SessionEventType, createToolCallId, type ToolCallId } from "@zcode/contracts";
import type { ClaudeInteractionAnswer } from "./contract.js";
import { registerClaudeInteraction } from "./interactionBridge.js";
import { ALLOW_OPTION_IDS } from "./claudeChatToolSets.js";
import type { ActiveTurn } from "./claudeChatTurn.js";

export interface ClaudeControlPort {
  write(line: string): void;
  emit(turn: ActiveTurn, type: SessionEventType, payload: unknown): void;
  /** Releases pending permission interactions when the turn/session ends. */
  readonly pendingInteractions: Set<() => void>;
}

export function handleClaudeControlRequest(
  port: ClaudeControlPort,
  getTurn: () => ActiveTurn | null,
  raw: Record<string, unknown>,
): void {
  const requestId = typeof raw.request_id === "string" ? raw.request_id : "";
  const request =
    typeof raw.request === "object" && raw.request !== null
      ? (raw.request as Record<string, unknown>)
      : null;
  if (requestId === "" || !request) return;
  const turn = getTurn();
  if (request.subtype !== "can_use_tool" || !turn) {
    // Always answer so the CLI never waits forever.
    port.write(
      claudeControlErrorLine(
        requestId,
        turn ? `Unsupported control request: ${String(request.subtype)}` : "No active turn",
      ),
    );
    return;
  }

  const toolName = typeof request.tool_name === "string" ? request.tool_name : "tool";
  const toolUseId = typeof request.tool_use_id === "string" ? request.tool_use_id : requestId;
  const toolCallId: ToolCallId = createToolCallId(toolUseId);
  const interactionId = `${CLAUDE_INTERACTION_PREFIX}${requestId}`;
  const input = request.input ?? {};
  const suggestions = Array.isArray(request.permission_suggestions)
    ? request.permission_suggestions
    : [];

  const release = registerClaudeInteraction(interactionId, (answer: ClaudeInteractionAnswer) => {
    release();
    port.pendingInteractions.delete(release);
    const allowed =
      answer.action === "accept" ||
      (answer.optionId !== undefined && ALLOW_OPTION_IDS.has(answer.optionId));
    const remember =
      (answer.optionId === "allowAlways" || answer.optionId === "allowSession") &&
      suggestions.length > 0;
    port.write(
      claudePermissionResponseLine(requestId, {
        behavior: allowed ? "allow" : "deny",
        ...(allowed ? { updatedInput: input } : {}),
        ...(remember ? { updatedPermissions: suggestions } : {}),
        ...(!allowed && answer.freeText ? { message: answer.freeText } : {}),
      }),
    );
    if (allowed) {
      port.emit(turn, SessionEventType.PermissionResolved, {
        requestId: interactionId,
        toolCallId,
        decision: "allow",
      });
    } else {
      port.emit(turn, SessionEventType.PermissionDenied, {
        toolCallId,
        toolName,
        reason: answer.freeText || "Denied by user",
      });
    }
  });
  port.pendingInteractions.add(release);
  port.emit(turn, SessionEventType.PermissionRequested, {
    requestId: interactionId,
    toolCallId,
    toolName,
    riskLevel: "medium",
    reason: typeof request.description === "string" ? request.description : toolName,
    input,
    fullAccessSupported: false,
  });
}
