// Fungu: kartu pertanyaan AskUserQuestion dari chat Claude (docs/fungu/kartu-pertanyaan-claude.md).
// CLI mengirim can_use_tool dengan requires_user_interaction; adapter wajib menampilkan kartu
// (bukan auto-allow, termasuk sesi Full access) dan mengembalikan jawaban lewat updatedInput.
import { describe, expect, it } from "vitest";
import { SessionEventType } from "@zcode/contracts";
import {
  handleClaudeControlRequest,
  type ClaudeControlPort,
} from "../src/claude-cli-runtime/claudeChatControl.js";
import type { ActiveTurn } from "../src/claude-cli-runtime/claudeChatTurn.js";
import { resolveClaudeInteraction } from "../src/claude-cli-runtime/interactionBridge.js";

const turn = { turnId: "turn-q", traceContext: { traceId: "trc_q" } } as unknown as ActiveTurn;

const askUserQuestionRequest = (requestId: string) => ({
  type: "control_request",
  request_id: requestId,
  request: {
    subtype: "can_use_tool",
    tool_name: "AskUserQuestion",
    tool_use_id: `toolu_${requestId}`,
    input: {
      questions: [
        {
          question: "Warna mana?",
          header: "Warna",
          options: [
            { label: "Red", description: "Merah" },
            { label: "Blue", description: "Biru" },
          ],
          multiSelect: false,
        },
        {
          question: "Ukuran mana?",
          header: "Ukuran",
          options: [
            { label: "Small", description: "Kecil" },
            { label: "Large", description: "Besar" },
          ],
          multiSelect: false,
        },
      ],
    },
    requires_user_interaction: true,
  },
});

interface TestPort extends ClaudeControlPort {
  readonly lines: string[];
  readonly events: Array<{ type: string; payload: unknown }>;
  readonly pendingApprovals: Map<string, () => void>;
  readonly pendingInteractions: Set<() => void>;
}

const createPort = (autoAllow: boolean): TestPort => {
  const lines: string[] = [];
  const events: Array<{ type: string; payload: unknown }> = [];
  return {
    lines,
    events,
    pendingApprovals: new Map<string, () => void>(),
    pendingInteractions: new Set<() => void>(),
    write: (line) => lines.push(line),
    emit: (_turn, type, payload) => events.push({ type, payload }),
    shouldAutoAllow: () => autoAllow,
    grantPermissionMode: () => undefined,
  };
};

const parseLine = (line: string): Record<string, unknown> => JSON.parse(line) as Record<string, unknown>;

/** Body `control_response.response` (satu level di bawah envelope). */
const parseResponseBody = (line: string): Record<string, unknown> => {
  const envelope = parseLine(line) as { response?: { response?: Record<string, unknown> } };
  return envelope.response?.response ?? {};
};

describe("AskUserQuestion dari Claude CLI", () => {
  it("tetap menampilkan kartu walau sesi Full access (tidak auto-allow)", () => {
    const port = createPort(true);
    const requestId = "req-question-full-access";
    handleClaudeControlRequest(port, () => turn, askUserQuestionRequest(requestId));

    expect(port.lines).toEqual([]);
    const requested = port.events.find(
      (event) => event.type === SessionEventType.PermissionRequested,
    );
    expect(requested?.payload).toMatchObject({
      requestId: `claude:${requestId}`,
      toolName: "AskUserQuestion",
      reason: "Warna mana?",
      fullAccessSupported: false,
    });
    expect(port.pendingInteractions.size).toBe(1);
    // Pertanyaan tidak boleh ikut auto-approve saat sesi pindah ke Full access.
    expect(port.pendingApprovals.size).toBe(0);
  });

  it("mengirim jawaban sebagai updatedInput.answers", () => {
    const port = createPort(false);
    const requestId = "req-question-answer";
    handleClaudeControlRequest(port, () => turn, askUserQuestionRequest(requestId));

    const resolved = resolveClaudeInteraction(`claude:${requestId}`, {
      action: "accept",
      content: { answers: { "Warna mana?": "Blue", "Ukuran mana?": "Large" } },
    });
    expect(resolved).toBe(true);

    const response = parseResponseBody(port.lines[0] ?? "") as {
      behavior: string;
      updatedInput: Record<string, unknown>;
    };
    expect(response.behavior).toBe("allow");
    expect(response.updatedInput.answers).toEqual({
      "Warna mana?": "Blue",
      "Ukuran mana?": "Large",
    });
    // Input asli tetap utuh supaya CLI bisa menjalankan tool.
    expect(response.updatedInput.questions).toHaveLength(2);
    expect(
      port.events.some((event) => event.type === SessionEventType.PermissionResolved),
    ).toBe(true);
    expect(port.pendingInteractions.size).toBe(0);
  });

  it("menolak kartu mengirim behavior deny, bukan jawaban palsu", () => {
    const port = createPort(false);
    const requestId = "req-question-decline";
    handleClaudeControlRequest(port, () => turn, askUserQuestionRequest(requestId));

    resolveClaudeInteraction(`claude:${requestId}`, {
      action: "decline",
      freeText: "tidak sekarang",
    });

    const response = parseResponseBody(port.lines[0] ?? "") as {
      behavior: string;
      message?: string;
    };
    expect(response.behavior).toBe("deny");
    expect(response.message).toBe("tidak sekarang");
    expect(
      port.events.some((event) => event.type === SessionEventType.PermissionDenied),
    ).toBe(true);
  });

  it("izin alat biasa tetap auto-allow saat target Full access", () => {
    const port = createPort(true);
    handleClaudeControlRequest(port, () => turn, {
      type: "control_request",
      request_id: "req-edit",
      request: {
        subtype: "can_use_tool",
        tool_name: "Edit",
        tool_use_id: "toolu_edit",
        input: { file_path: "a.ts" },
      },
    });

    const response = parseResponseBody(port.lines[0] ?? "") as { behavior: string };
    expect(response.behavior).toBe("allow");
    expect(
      port.events.some((event) => event.type === SessionEventType.PermissionRequested),
    ).toBe(false);
  });
});
