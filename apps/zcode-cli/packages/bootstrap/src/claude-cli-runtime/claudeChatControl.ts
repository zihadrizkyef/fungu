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
import { permissionGrantMode } from "@zcode/shared/zcode-protocol-v4";
import { SessionEventType, createToolCallId, type ToolCallId } from "@zcode/contracts";
import {
  applyQuestionAnswersToInput,
  firstQuestionText,
  isAskUserQuestionToolName,
} from "../external-engine/index.js";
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
  /**
   * Izin yang masih menggantung, bisa dijawab otomatis saat sesi pindah ke Full access
   * (docs/fungu/claude-subscription.md §4).
   */
  readonly pendingApprovals: Map<string, () => void>;
  /** Target sesi sudah Full access walau proses CLI belum di-spawn ulang dengan bypass. */
  shouldAutoAllow(): boolean;
  /** Jawaban card "Allow and switch to …": izin + ganti mode sesi dalam satu aksi. */
  grantPermissionMode(turn: ActiveTurn, interactionId: string, mode: "guarded" | "yolo"): void;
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
  // AskUserQuestion bukan izin: CLI selalu menunggu jawaban (`requires_user_interaction`)
  // dan menjalankan tool setelah `updatedInput.answers` diterima, bahkan di bypassPermissions.
  const isQuestion = isAskUserQuestionToolName(toolName);

  // Fungu: sesi sudah dipindah ke Full access tapi proses masih mode lama (masuk
  // bypassPermissions hanya sah saat spawn). Jangan tampilkan card baru; jawab allow langsung.
  // Khusus pertanyaan: kartu tetap wajib tampil — auto-allow membuat Claude menerima
  // "user did not answer" tanpa user pernah melihat pertanyaannya.
  if (!isQuestion && port.shouldAutoAllow()) {
    port.write(
      claudePermissionResponseLine(requestId, { behavior: "allow", updatedInput: input }),
    );
    port.emit(turn, SessionEventType.PermissionResolved, {
      requestId: interactionId,
      toolCallId,
      decision: "allow",
    });
    return;
  }

  let release = (): void => {};
  // Card yang sudah tampil ikut dibereskan saat user memindah mode ke Full access di tengah run.
  const autoApprove = (): void => {
    port.pendingApprovals.delete(interactionId);
    port.pendingInteractions.delete(cancel);
    release();
    port.write(
      claudePermissionResponseLine(requestId, { behavior: "allow", updatedInput: input }),
    );
    port.emit(turn, SessionEventType.PermissionResolved, {
      requestId: interactionId,
      toolCallId,
      decision: "allow",
    });
  };

  const cancel = (): void => {
    port.pendingInteractions.delete(cancel);
    port.pendingApprovals.delete(interactionId);
    release();
    port.write(claudePermissionResponseLine(requestId, { behavior: "deny" }));
    port.emit(turn, SessionEventType.PermissionDenied, {
      toolCallId,
      toolName,
      reason: "Turn ended before approval",
    });
  };
  release = registerClaudeInteraction(interactionId, (answer: ClaudeInteractionAnswer) => {
    release();
    port.pendingInteractions.delete(cancel);
    port.pendingApprovals.delete(interactionId);
    // "Allow and switch to Full access/Guarded" menjawab izin sekaligus mengganti mode sesi
    // (docs/fungu/claude-subscription.md §4). Mode di-set sebelum baris allow ditulis supaya
    // request berikutnya di giliran yang sama sudah memakai target baru. Kartu pertanyaan tidak
    // punya aksi mode, jadi option id-nya tidak pernah diperlakukan sebagai grant.
    const grantMode = isQuestion ? undefined : permissionGrantMode(answer.optionId);
    const allowed =
      answer.action === "accept" ||
      (answer.optionId !== undefined &&
        (ALLOW_OPTION_IDS.has(answer.optionId) || grantMode !== undefined));
    if (allowed && grantMode) port.grantPermissionMode(turn, interactionId, grantMode);
    // Jawaban kartu pertanyaan dikirim sebagai `updatedInput.answers`; CLI baru menjalankan
    // AskUserQuestion setelah menerimanya (docs/fungu/kartu-pertanyaan-claude.md).
    const updatedInput = isQuestion
      ? (applyQuestionAnswersToInput(input, answer.content) ?? input)
      : input;
    const remember =
      !isQuestion &&
      (answer.optionId === "allowAlways" || answer.optionId === "allowSession") &&
      suggestions.length > 0;
    port.write(
      claudePermissionResponseLine(requestId, {
        behavior: allowed ? "allow" : "deny",
        ...(allowed ? { updatedInput } : {}),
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
  port.pendingInteractions.add(cancel);
  // Pertanyaan tidak ikut auto-approve saat sesi pindah ke Full access di tengah run; user
  // tetap harus melihat dan menjawabnya.
  if (!isQuestion) port.pendingApprovals.set(interactionId, autoApprove);
  // Fungu bugfix: can_use_tool tiba sebelum blok tool_use di-stream, jadi interaksi izin bisa
  // ada tanpa tool row. Turn-end dulu hanya melepas responder (release) tanpa mengirim event
  // apa pun; closeOpenToolRows di product-projection hanya menghapus interaksi yang
  // toolCallId-nya cocok dengan tool row yang tertutup, sehingga dialog izinnya macet selamanya
  // ("no pending interaction (idempotent)" saat user menekan Allow). Handle cancel di bawah
  // mengirim PermissionDenied — jalur yang sama dengan penolakan oleh user — sehingga
  // settlePermission menghapus interaksinya (dan menutup tool row bila ada).
  port.emit(turn, SessionEventType.PermissionRequested, {
    requestId: interactionId,
    toolCallId,
    toolName,
    riskLevel: isQuestion ? "low" : "medium",
    reason: isQuestion
      ? (firstQuestionText(input) ?? toolName)
      : typeof request.description === "string"
        ? request.description
        : toolName,
    input,
    // Fungu: UI boleh menawarkan "Allow and switch to Full access/Guarded" untuk chat Claude,
    // sama seperti permintaan dari ZCode Agent (docs/fungu/claude-subscription.md §4).
    // Kartu pertanyaan bukan izin alat, jadi tanpa tawaran ganti mode.
    fullAccessSupported: !isQuestion,
  });
}
