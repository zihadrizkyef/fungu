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
  /**
   * Cancel handles for permission interactions that are still awaiting an answer.
   * Turn end invokes each handle: it settles the interaction (PermissionDenied) so the
   * v4 projection drops the stale dialog (docs/fungu/claude-subscription.md §4).
   */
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
    port.pendingInteractions.delete(cancel);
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
  // Fungu bugfix: can_use_tool tiba sebelum blok tool_use di-stream, jadi interaksi izin bisa
  // ada tanpa tool row. Turn-end dulu hanya melepas responder (release) tanpa mengirim event
  // apa pun; closeOpenToolRows di product-projection hanya menghapus interaksi yang
  // toolCallId-nya cocok dengan tool row yang tertutup, sehingga dialog izinnya macet selamanya
  // ("no pending interaction (idempotent)" saat user menekan Allow). Handle cancel di bawah
  // mengirim PermissionDenied — jalur yang sama dengan penolakan oleh user — sehingga
  // settlePermission menghapus interaksinya (dan menutup tool row bila ada).
  const cancel = (): void => {
    port.pendingInteractions.delete(cancel);
    release();
    port.write(claudePermissionResponseLine(requestId, { behavior: "deny" }));
    port.emit(turn, SessionEventType.PermissionDenied, {
      toolCallId,
      toolName,
      reason: "Turn ended before approval",
    });
  };
  port.pendingInteractions.add(cancel);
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
