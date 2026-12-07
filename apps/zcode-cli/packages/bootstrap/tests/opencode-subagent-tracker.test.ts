// Fungu: tracker subagent opencode (docs/fungu/subagent-panel-claude.md, bagian opencode, O2).
// Port palsu memakai rantai promise sungguhan (enqueue) dan handle palsu mencatat event sesi anak.
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  createMessageId,
  createQueryId,
  createSessionId,
  createToolCallId,
  createTurnId,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import type { OpencodeChildUpdate } from "@zcode/shared/opencode";
import type { ExternalChildSessionHandle, ExternalChildSessionInput } from "../src/external-engine/index.js";
import {
  OpencodeSubagentTracker,
  type OpencodeSubagentPort,
} from "../src/opencode-acp-runtime/opencodeSubagent.js";
import type { OpencodeActiveTurn } from "../src/opencode-acp-runtime/opencodeTurn.js";

const PARENT_OPENCODE_CHILD_ID = "ses_db154b8d5ffenWxAYZRzYcXSky";
const TOOL_CALL_ID = "call_c1bec5113fd147aebfe02aaa";
const AGENT_ID = String(createToolCallId(TOOL_CALL_ID));
const FUNGU_CHILD_ID = createSessionId(`subagent_${AGENT_ID}`);
const WORKING_DIRECTORY = "/tmp/opencode-subagent";

const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 5));
};

function makeTurn(): OpencodeActiveTurn {
  return {
    turnId: createTurnId(),
    queryId: createQueryId(),
    userMessageId: createMessageId(),
    assistantMessageId: createMessageId(),
    traceContext: { traceId: "trc_parent" } as TraceContext,
    text: "",
    segments: [],
    openText: null,
    openThinking: null,
    toolCallCount: 0,
    startedAt: Date.now(),
    resolve: () => undefined,
    reject: () => undefined,
  };
}

interface RecordedParentEvent {
  type: SessionEventType;
  payload: Record<string, unknown>;
}

/** Port palsu: `enqueue` = rantai promise sungguhan; `appendNow` hanya dipanggil dari dalamnya. */
class FakePort implements OpencodeSubagentPort {
  readonly events: RecordedParentEvent[] = [];
  private queue: Promise<void> = Promise.resolve();

  emit(_turn: OpencodeActiveTurn, type: SessionEventType, payload: unknown): void {
    this.events.push({ type, payload: payload as Record<string, unknown> });
  }

  enqueue(task: () => Promise<void>): void {
    this.queue = this.queue.then(task).catch(() => undefined);
  }

  async appendNow(
    _turn: OpencodeActiveTurn,
    type: SessionEventType,
    payload: unknown,
  ): Promise<void> {
    this.events.push({ type, payload: payload as Record<string, unknown> });
  }

  async idle(): Promise<void> {
    await this.queue;
  }
}

function fakeHandle(events: SessionEvent[]): ExternalChildSessionHandle {
  return {
    sessionId: FUNGU_CHILD_ID,
    appendEvent: async (event) => {
      events.push(event);
    },
  };
}

/** `openChildSession` yang bisa ditahan; memungkinkan cek urutan sebelum record sesi ada. */
function deferredOpen() {
  const calls: ExternalChildSessionInput[] = [];
  let settleOpen!: (handle: ExternalChildSessionHandle) => void;
  let failOpen!: (error: unknown) => void;
  const open = (input: ExternalChildSessionInput): Promise<ExternalChildSessionHandle> => {
    calls.push(input);
    return new Promise((resolve, reject) => {
      settleOpen = resolve;
      failOpen = reject;
    });
  };
  return {
    open,
    calls,
    settleOpen: (handle: ExternalChildSessionHandle) => settleOpen(handle),
    failOpen: (error: unknown) => failOpen(error),
  };
}

function childUpdate(
  update: Record<string, unknown>,
  overrides: Partial<OpencodeChildUpdate> = {},
): OpencodeChildUpdate {
  return {
    childSessionId: PARENT_OPENCODE_CHILD_ID,
    parentSessionId: "ses_db154cc97ffe6U3kSfiwnC7Phs",
    depth: 1,
    title: "Read CATATAN.md and ls",
    kind: "update",
    update,
    ...overrides,
  };
}

function textChunk(text: string): OpencodeChildUpdate {
  return childUpdate({
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text },
  });
}

function statusUpdate(status: string): OpencodeChildUpdate {
  return childUpdate({}, { kind: "status", status, update: undefined });
}

function parentUpdate(update: Record<string, unknown>): Record<string, unknown> {
  return update;
}

const SUBAGENT_TOOL_CALL = parentUpdate({
  sessionUpdate: "tool_call",
  toolCallId: TOOL_CALL_ID,
  name: "subagent",
  title: "subagent",
  kind: "think",
  status: "pending",
  rawInput: {},
});

const SUBAGENT_INPUT = parentUpdate({
  sessionUpdate: "tool_call_update",
  toolCallId: TOOL_CALL_ID,
  status: "in_progress",
  kind: "think",
  title: "subagent",
  rawInput: {
    agent: "general",
    description: "Read CATATAN.md and ls",
    prompt: "Working directory: /tmp/demo\n\nRead CATATAN.md and run ls.",
  },
});

const SUBAGENT_LINK = parentUpdate({
  sessionUpdate: "tool_call_update",
  toolCallId: TOOL_CALL_ID,
  status: "completed",
  title: "subagent",
  content: [{ type: "content", content: { type: "text", text: "The subagent is working." } }],
  rawOutput: { metadata: { sessionID: PARENT_OPENCODE_CHILD_ID, status: "running" } },
});

type OpenChildSession = (input: ExternalChildSessionInput) => Promise<ExternalChildSessionHandle>;

function newTracker(open: OpenChildSession): OpencodeSubagentTracker {
  return new OpencodeSubagentTracker({
    openChildSession: () => open,
    sessionStore: () => undefined,
    workingDirectory: WORKING_DIRECTORY,
  });
}

describe("OpencodeSubagentTracker", () => {
  it("memutar ulang update anak yang tiba sebelum penghubung ke sesi anak, berurutan", async () => {
    const port = new FakePort();
    const childEvents: SessionEvent[] = [];
    const handle = deferredOpen();
    const tracker = newTracker(handle.open);
    const turn = makeTurn();

    // opencode mengirim child_update sebelum tool_call_update induk membawa sessionID.
    tracker.onChildUpdate(port, statusUpdate("created"));
    tracker.onChildUpdate(port, textChunk("Halo "));
    tracker.onChildUpdate(port, textChunk("dunia"));

    tracker.onParentUpdate(port, turn, SUBAGENT_TOOL_CALL);
    tracker.onParentUpdate(port, turn, SUBAGENT_INPUT);
    tracker.onParentUpdate(port, turn, SUBAGENT_LINK);
    await settle();
    handle.settleOpen(fakeHandle(childEvents));
    await port.idle();
    await settle();

    const types = childEvents.map((event) => event.type);
    expect(types[0]).toBe(SessionEventType.TurnStarted);
    expect(
      childEvents
        .filter((event) => event.type === SessionEventType.ModelStreaming)
        .map((event) => (event.payload as { delta: string }).delta)
        .filter((delta) => delta !== ""),
    ).toEqual(["Halo ", "dunia"]);
    expect(childEvents.every((event) => event.sessionId === FUNGU_CHILD_ID)).toBe(true);
  });

  it("meng-append SubagentSpawned ber-childSessionId setelah openChildSession selesai", async () => {
    const port = new FakePort();
    const childEvents: SessionEvent[] = [];
    const handle = deferredOpen();
    const tracker = newTracker(handle.open);
    const turn = makeTurn();

    tracker.onParentUpdate(port, turn, SUBAGENT_TOOL_CALL);
    tracker.onParentUpdate(port, turn, SUBAGENT_INPUT);
    tracker.onParentUpdate(port, turn, SUBAGENT_LINK);
    await settle();
    // Record sesi anak belum dibuat: SubagentSpawned belum boleh di-append.
    expect(handle.calls).toHaveLength(1);
    expect(port.events).toHaveLength(0);

    handle.settleOpen(fakeHandle(childEvents));
    await port.idle();
    await settle();

    const spawned = port.events.find((event) => event.type === SessionEventType.SubagentSpawned);
    expect(spawned?.payload).toMatchObject({
      agentId: AGENT_ID,
      parentToolCallId: AGENT_ID,
      agentType: "general",
      description: "Read CATATAN.md and ls",
      background: true,
      childSessionId: FUNGU_CHILD_ID,
    });
    expect(spawned?.payload.childSessionId).toBe(FUNGU_CHILD_ID);
  });

  it("memetakan teks per token dan tool anak ke event sesi anak", async () => {
    const port = new FakePort();
    const childEvents: SessionEvent[] = [];
    const handle = deferredOpen();
    const tracker = newTracker(handle.open);
    const turn = makeTurn();

    tracker.onParentUpdate(port, turn, SUBAGENT_TOOL_CALL);
    tracker.onParentUpdate(port, turn, SUBAGENT_INPUT);
    tracker.onParentUpdate(port, turn, SUBAGENT_LINK);
    await settle();
    handle.settleOpen(fakeHandle(childEvents));
    await port.idle();
    await settle();

    tracker.onChildUpdate(port, textChunk("Fungu "));
    tracker.onChildUpdate(port, textChunk("adalah fork ZCode."));
    tracker.onChildUpdate(
      port,
      childUpdate({
        sessionUpdate: "tool_call",
        toolCallId: `${PARENT_OPENCODE_CHILD_ID}:call_read`,
        name: "read",
        title: "read",
        kind: "read",
        status: "pending",
        rawInput: {},
      }),
    );
    tracker.onChildUpdate(
      port,
      childUpdate({
        sessionUpdate: "tool_call_update",
        toolCallId: `${PARENT_OPENCODE_CHILD_ID}:call_read`,
        status: "completed",
        kind: "read",
        rawInput: { path: "CATATAN.md" },
        content: [{ type: "content", content: { type: "text", text: "Fungu adalah fork ZCode." } }],
      }),
    );
    await settle();

    const types = childEvents.map((event) => event.type);
    expect(types).toContain(SessionEventType.ModelStreaming);
    expect(types).toContain(SessionEventType.ToolCallScheduled);
    expect(types).toContain(SessionEventType.ToolCallResult);
    const scheduled = childEvents.find((event) => event.type === SessionEventType.ToolCallScheduled);
    expect((scheduled?.payload as { toolName: string }).toolName).toBe("Read");
    expect(childEvents.every((event) => event.sessionId === FUNGU_CHILD_ID)).toBe(true);
  });

  it("status completed menutup giliran anak dan mengirim SubagentStopped success di induk", async () => {
    const port = new FakePort();
    const childEvents: SessionEvent[] = [];
    const handle = deferredOpen();
    const tracker = newTracker(handle.open);
    const turn = makeTurn();

    tracker.onParentUpdate(port, turn, SUBAGENT_TOOL_CALL);
    tracker.onParentUpdate(port, turn, SUBAGENT_INPUT);
    tracker.onParentUpdate(port, turn, SUBAGENT_LINK);
    await settle();
    handle.settleOpen(fakeHandle(childEvents));
    await port.idle();
    await settle();

    tracker.onChildUpdate(port, textChunk("Laporan subagent."));
    tracker.onChildUpdate(port, statusUpdate("completed"));
    await settle();

    const complete = childEvents.at(-1);
    expect(complete?.type).toBe(SessionEventType.TurnComplete);
    expect(complete?.payload).toMatchObject({ resultType: "success", response: "Laporan subagent." });

    const stopped = port.events.find((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped?.payload).toMatchObject({
      agentId: AGENT_ID,
      parentToolCallId: AGENT_ID,
      status: "success",
      childSessionId: FUNGU_CHILD_ID,
      result: "Laporan subagent.",
    });
  });

  it("openChildSession menolak: SubagentSpawned tanpa childSessionId dan tanpa event anak", async () => {
    const port = new FakePort();
    const childEvents: SessionEvent[] = [];
    const handle = deferredOpen();
    const tracker = newTracker(handle.open);
    const turn = makeTurn();

    tracker.onParentUpdate(port, turn, SUBAGENT_TOOL_CALL);
    tracker.onParentUpdate(port, turn, SUBAGENT_INPUT);
    tracker.onParentUpdate(port, turn, SUBAGENT_LINK);
    await settle();
    handle.failOpen(new Error("no store"));
    await port.idle();
    await settle();

    tracker.onChildUpdate(port, textChunk("teks anak"));
    tracker.onChildUpdate(port, statusUpdate("completed"));
    await settle();

    const spawned = port.events.find((event) => event.type === SessionEventType.SubagentSpawned);
    expect(spawned?.payload).toMatchObject({ agentId: AGENT_ID, background: true });
    expect(spawned?.payload.childSessionId).toBeUndefined();
    expect(childEvents).toHaveLength(0);

    const stopped = port.events.find((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped?.payload.status).toBe("success");
    expect(stopped?.payload.childSessionId).toBeUndefined();
  });
});
