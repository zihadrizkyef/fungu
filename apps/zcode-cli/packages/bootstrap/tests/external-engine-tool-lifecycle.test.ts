// Fungu: tes helper siklus hidup tool mesin luar (docs/fungu/mesin-luar-agnostik.md, "Siklus hidup tool bersama").
// Port palsu mencatat setiap emit dan simpan; helper diuji langsung tanpa engine.
import { describe, expect, it } from "vitest";
import { SessionEventType, createPartId } from "@zcode/contracts";
import {
  finishExternalTool,
  startExternalTool,
  type ExternalToolPort,
  type ExternalToolRecord,
} from "../src/external-engine/index.js";

interface FakeTurn {
  assistantMessageId: string;
  toolCallCount: number;
}

function createFakePort() {
  const emitted: Array<{ type: SessionEventType; payload: any }> = [];
  const saved: Array<{ key: string; status: string; output?: string }> = [];
  const port: ExternalToolPort<FakeTurn> = {
    emit: (_turn, type, payload) => {
      emitted.push({ type, payload });
    },
    persist: (task) => {
      void task();
    },
    saveToolPart: async (_turn, key, status, output) => {
      saved.push({ key, status, ...(output !== undefined ? { output } : {}) });
    },
  };
  return { port, emitted, saved };
}

function createRecord(): ExternalToolRecord {
  return { partId: createPartId(), startedAt: Date.now(), tool: "Bash", input: { command: "ls" } };
}

describe("external-engine tool lifecycle", () => {
  it("announces the tool once and stores one pending row", () => {
    const { port, emitted, saved } = createFakePort();
    const turn: FakeTurn = { assistantMessageId: "msg-1", toolCallCount: 0 };
    const record = createRecord();

    startExternalTool(port, turn, "call-1", record, true);
    startExternalTool(port, turn, "call-1", record, true);

    expect(emitted.map((e) => e.type)).toEqual([
      SessionEventType.ToolCallScheduled,
      SessionEventType.ToolCallStarted,
    ]);
    expect(emitted[0]?.payload.toolName).toBe("Bash");
    expect(emitted[0]?.payload.assistantMessageId).toBe("msg-1");
    expect(emitted[1]?.payload.readOnly).toBe(true);
    expect(turn.toolCallCount).toBe(1);
    expect(saved).toEqual([{ key: "call-1", status: "pending" }]);
  });

  it("emits a successful result without error and saves it as completed", () => {
    const { port, emitted, saved } = createFakePort();
    const turn: FakeTurn = { assistantMessageId: "msg-1", toolCallCount: 0 };
    const record = createRecord();
    startExternalTool(port, turn, "call-1", record, false);

    finishExternalTool(port, turn, "call-1", record, true, "output text");

    const result = emitted.at(-1);
    expect(result?.type).toBe(SessionEventType.ToolCallResult);
    expect(result?.payload.result).toEqual({ success: true, content: "output text" });
    expect(result?.payload.result.error).toBeUndefined();
    expect(saved.at(-1)).toEqual({ key: "call-1", status: "completed", output: "output text" });
  });

  it("truncates the error message to 500 characters and saves it as error", () => {
    const { port, emitted, saved } = createFakePort();
    const turn: FakeTurn = { assistantMessageId: "msg-1", toolCallCount: 0 };
    const record = createRecord();
    startExternalTool(port, turn, "call-1", record, false);
    const longText = "x".repeat(600);

    finishExternalTool(port, turn, "call-1", record, false, longText);

    const result = emitted.at(-1);
    expect(result?.payload.result.success).toBe(false);
    expect(result?.payload.result.error.type).toBe("tool_error");
    expect(result?.payload.result.error.message).toHaveLength(500);
    expect(saved.at(-1)?.status).toBe("error");
  });

  it("emits the result only once even when finished twice", () => {
    const { port, emitted, saved } = createFakePort();
    const turn: FakeTurn = { assistantMessageId: "msg-1", toolCallCount: 0 };
    const record = createRecord();
    startExternalTool(port, turn, "call-1", record, false);

    finishExternalTool(port, turn, "call-1", record, true, "first");
    finishExternalTool(port, turn, "call-1", record, true, "second");

    const results = emitted.filter((e) => e.type === SessionEventType.ToolCallResult);
    expect(results).toHaveLength(1);
    expect(results[0]?.payload.result.content).toBe("first");
    expect(saved.filter((s) => s.status === "completed")).toHaveLength(1);
  });
});
