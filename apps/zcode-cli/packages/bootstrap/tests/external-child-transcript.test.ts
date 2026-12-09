// Fungu: tes helper giliran sesi anak generik (docs/fungu/subagent-panel-claude.md, H4).
// Helper tidak boleh tahu apa pun tentang Claude/opencode; yang diuji hanya urutan event,
// sessionId anak, cabang finish, dan perilaku antrean saat handle belum/gagal siap.
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  type SessionEvent,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import { ExternalChildTranscript } from "../src/external-engine/childTranscript.js";
import type { ExternalChildSessionHandle } from "../src/external-engine/index.js";

const childSessionId = "sess_child" as SessionId;
const traceContext = { traceId: "trc_child" } as TraceContext;

/** Handle palsu yang mencatat setiap event yang di-append. */
function fakeHandle(events: SessionEvent[]): ExternalChildSessionHandle {
  return {
    sessionId: childSessionId,
    appendEvent: async (event) => {
      events.push(event);
    },
  };
}

const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 5));
};

function newTranscript(
  events: SessionEvent[],
  handle: Promise<ExternalChildSessionHandle> = Promise.resolve(fakeHandle(events)),
): ExternalChildTranscript {
  return new ExternalChildTranscript({
    handle,
    traceContext,
    workingDirectory: "/tmp/child",
    agentName: "test-agent",
  });
}

describe("ExternalChildTranscript", () => {
  it("mengirim event sesuai urutan stream dan memakai sessionId anak", async () => {
    const events: SessionEvent[] = [];
    const transcript = newTranscript(events);

    transcript.start("halo subagent");
    transcript.delta("text", "jawaban");
    transcript.toolStart("tool-1", "Read", { path: "README.md" }, true);
    transcript.toolFinish("tool-1", true, "isi file");
    await settle();
    transcript.finish("success");
    await settle();

    expect(events.map((event) => event.type)).toEqual([
      SessionEventType.TurnStarted,
      SessionEventType.ModelStreaming,
      SessionEventType.ModelStreaming,
      // toolStart menutup segmen teks yang terbuka sebelum Scheduled/Started.
      SessionEventType.ModelStreaming,
      SessionEventType.ToolCallScheduled,
      SessionEventType.ToolCallStarted,
      SessionEventType.ToolCallResult,
      SessionEventType.TurnComplete,
    ]);
    expect(events.every((event) => event.sessionId === childSessionId)).toBe(true);

    const complete = events.at(-1);
    expect(complete?.type).toBe(SessionEventType.TurnComplete);
    expect(complete?.payload).toMatchObject({
      response: "jawaban",
      tokenCount: 0,
      toolCallCount: 1,
      resultType: "success",
    });
    expect(transcript.sessionId).toBe(childSessionId);
  });

  it("finish(cancelled) memakai TurnComplete resultType cancelled", async () => {
    const events: SessionEvent[] = [];
    const transcript = newTranscript(events);

    transcript.start("halo");
    transcript.delta("text", "sebagian");
    await settle();
    transcript.finish("cancelled");
    await settle();

    const last = events.at(-1);
    expect(last?.type).toBe(SessionEventType.TurnComplete);
    expect(last?.payload).toMatchObject({ resultType: "cancelled", response: "sebagian" });
    expect(events.some((event) => event.type === SessionEventType.TurnError)).toBe(false);
  });

  it("finish(failed) memancarkan TurnError subagent", async () => {
    const events: SessionEvent[] = [];
    const transcript = newTranscript(events);

    transcript.start("halo");
    await settle();
    transcript.finish("failed", "proses mati");
    await settle();

    const last = events.at(-1);
    expect(last?.type).toBe(SessionEventType.TurnError);
    expect(last?.payload).toMatchObject({
      error: {
        type: "fungu.external.subagent",
        code: "subagent_failed",
        message: "proses mati",
        retryable: false,
      },
    });
    expect(events.some((event) => event.type === SessionEventType.TurnComplete)).toBe(false);
  });

  it("handle yang ditolak tidak menghasilkan event maupun exception", async () => {
    const events: SessionEvent[] = [];
    const warns: string[] = [];
    const transcript = new ExternalChildTranscript({
      handle: Promise.reject(new Error("gagal buka sesi")),
      traceContext,
      workingDirectory: "/tmp/child",
      agentName: "test-agent",
      logger: {
        debug: () => undefined,
        info: () => undefined,
        warn: (message) => {
          warns.push(message);
        },
        error: () => undefined,
        child() {
          return this;
        },
      },
    });

    expect(() => {
      transcript.start("halo");
      transcript.delta("text", "jawaban");
      transcript.toolStart("tool-1", "Read", {}, true);
      transcript.toolFinish("tool-1", true, "ok");
      transcript.finish("success");
    }).not.toThrow();
    await settle();

    expect(events).toEqual([]);
    expect(transcript.sessionId).toBeUndefined();
    // Warn hanya sekali untuk kegagalan membuka sesi, bukan per event.
    expect(warns.filter((message) => message.includes("failed to open"))).toHaveLength(1);
  });

  it("event yang dipanggil sebelum handle siap tetap terkirim berurutan", async () => {
    const events: SessionEvent[] = [];
    let resolveHandle!: (handle: ExternalChildSessionHandle) => void;
    const handle = new Promise<ExternalChildSessionHandle>((resolve) => {
      resolveHandle = resolve;
    });
    const transcript = newTranscript(events, handle);

    transcript.start("halo");
    transcript.delta("text", "a");
    transcript.delta("text", "b");
    expect(events).toEqual([]);

    resolveHandle(fakeHandle(events));
    await settle();

    expect(events[0]?.type).toBe(SessionEventType.TurnStarted);
    expect(events.filter((event) => event.type === SessionEventType.ModelStreaming)).toHaveLength(3);
    expect(events.every((event) => event.sessionId === childSessionId)).toBe(true);
  });

  it("finish hanya berlaku sekali dan method sesudahnya diabaikan", async () => {
    const events: SessionEvent[] = [];
    const transcript = newTranscript(events);

    transcript.start("halo");
    await settle();
    transcript.finish("success");
    await settle();
    const countAfterFinish = events.length;

    transcript.delta("text", "terlambat");
    transcript.toolStart("tool-2", "Bash", { command: "ls" }, false);
    transcript.finish("failed", "dua kali");
    await settle();

    expect(events).toHaveLength(countAfterFinish);
    expect(transcript.sessionId).toBe(childSessionId);
  });

  it("callID part tool sama dengan toolCallId event ToolCallScheduled", async () => {
    const events: SessionEvent[] = [];
    const parts: Array<Record<string, unknown>> = [];
    const store = {
      saveMessage: async () => undefined,
      savePart: async (part: Record<string, unknown>) => {
        parts.push(part);
      },
    } as unknown as SessionStorePort;
    const transcript = new ExternalChildTranscript({
      handle: Promise.resolve(fakeHandle(events)),
      traceContext,
      sessionStore: store,
      workingDirectory: "/tmp/child",
      agentName: "test-agent",
    });

    // Key mentah (Claude): event memakai id ternormalisasi, part harus memakai id yang sama.
    transcript.start("halo");
    transcript.toolStart("toolu_raw", "Read", { file_path: "a.ts" }, true);
    transcript.toolFinish("toolu_raw", true, "isi");
    await settle();

    const scheduledId = events
      .filter((event) => event.type === SessionEventType.ToolCallScheduled)
      .map((event) => String((event.payload as Record<string, unknown>).toolCallId));
    expect(scheduledId).toEqual(["tool_toolu_raw"]);
    const toolPart = parts.find((part) => part.type === "tool");
    expect(toolPart?.callID).toBe("tool_toolu_raw");
  });
});
