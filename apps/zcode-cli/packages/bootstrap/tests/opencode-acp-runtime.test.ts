// Fungu: opencode lewat ACP (docs/fungu/opencode-subscription.md). `opencode acp` dimock oleh
// peer ACP tiruan (opencode-acp-fake-peer.ts); tidak ada proses nyata.
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import { OpencodeNotInstalledError } from "@zcode/shared/opencode/node";
import { createOpencodeController } from "../src/opencode-acp-runtime/controller.js";
import { resolveOpencodeInteraction } from "../src/opencode-acp-runtime/interactionBridge.js";
import { OpencodeAcpSession } from "../src/opencode-acp-runtime/opencodeSession.js";
import {
  CONFIG_OPTIONS,
  FREE_MODEL,
  PAID_MODEL,
  standardPeer,
  type FakePeer,
  type RpcMessage,
} from "./opencode-acp-fake-peer.js";

const traceContext = { traceId: "trc_1" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;
const sessionId = "ses_oc_1" as SessionId;

const until = async (check: () => boolean, label: string): Promise<void> => {
  for (let i = 0; i < 400; i += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`timed out waiting for ${label}`);
};

function createSession(peer: FakePeer, extra: { resume?: string } = {}) {
  const events: SessionEvent[] = [];
  const ids: string[] = [];
  const session = new OpencodeAcpSession({
    sessionId,
    workingDirectory: process.cwd(),
    start: peer.start,
    resumeSessionId: extra.resume ?? null,
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
    onOpencodeSessionId: (id) => ids.push(id),
  });
  return { session, events, ids };
}

const types = (events: SessionEvent[]): string[] => events.map((event) => event.type as string);
const ofType = (events: SessionEvent[], type: SessionEventType): SessionEvent[] =>
  events.filter((event) => event.type === type);
const payload = (event: SessionEvent): Record<string, any> => event.payload as Record<string, any>;

const promptResult = (stopReason = "end_turn") => ({
  stopReason,
  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 20, cachedReadTokens: 5 },
});

const text = (sid: string, chunk: string) => ({
  sessionUpdate: "agent_message_chunk",
  messageId: "msg_1",
  content: { type: "text", text: chunk },
});

/** The prompt handler of a simple answering agent. */
function answering(chunks: string[]) {
  return (p: FakePeer, m: RpcMessage) => {
    const sid = String(m.params?.sessionId);
    for (const chunk of chunks) p.update(sid, text(sid, chunk));
    p.reply(m, promptResult());
  };
}

describe("opencode runtime: basic turn", () => {
  it("streams a free-model answer in event order and stores the opencode session id", async () => {
    const peer = standardPeer({ "session/prompt": answering(["po", "ng"]) });
    const { session, events, ids } = createSession(peer);

    const receipt = session.admitPrompt("reply with pong", {
      traceContext,
      model: FREE_MODEL,
    });
    expect(receipt.kind).toBe("started");
    if (receipt.kind === "started") await receipt.completion;

    expect(types(events)).toEqual([
      SessionEventType.ModelSelected,
      SessionEventType.TurnStarted,
      SessionEventType.ModelStreaming, // text_start
      SessionEventType.ModelStreaming, // delta "po"
      SessionEventType.ModelStreaming, // delta "ng"
      SessionEventType.ModelStreaming, // text_end
      SessionEventType.ModelComplete,
      SessionEventType.TurnComplete,
    ]);
    expect(payload(events[0]!).modelSelection).toEqual({
      providerId: "opencode-acp",
      modelId: FREE_MODEL,
    });
    const complete = payload(events.at(-1)!);
    expect(complete.response).toBe("pong");
    expect(complete.resultType).toBe("success");
    expect(payload(events.at(-2)!).usage.cacheReadTokens).toBe(5);
    expect(ids).toEqual(["ses_fake1"]);
    // handshake, then model switched (default was opencode-go/...), then prompt
    expect(peer.methods()).toEqual([
      "initialize",
      "session/new",
      "session/set_config_option",
      "session/prompt",
    ]);
    const setModel = peer.received.find((m) => m.method === "session/set_config_option")!;
    expect(setModel.params).toMatchObject({ configId: "model", value: FREE_MODEL });
    expect(peer.spawns[0]?.cwd).toBe(process.cwd());
    await session.close();
  });

  it("defaults to the first free model when no model is given and never sends a paid one", async () => {
    const peer = standardPeer({ "session/prompt": answering(["ok"]) });
    const { session } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    const setModel = peer.received.find((m) => m.method === "session/set_config_option")!;
    expect(setModel.params?.value).toBe("opencode/big-pickle");
    await session.close();
  });

  it("refuses a paid model with fungu.opencode.noFreeModel and never prompts", async () => {
    const peer = standardPeer({ "session/prompt": answering(["no"]) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, model: PAID_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).not.toContain("session/prompt");
    expect(payload(ofType(events, SessionEventType.TurnError)[0]!).error.code).toBe(
      "fungu.opencode.noFreeModel",
    );
    await session.close();
  });
});

describe("opencode runtime: tools", () => {
  it("defers ToolCall events until the input is known and normalizes Read paths", async () => {
    const peer = standardPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, {
          sessionUpdate: "agent_thought_chunk",
          messageId: "msg_1:reasoning:0",
          content: { type: "text", text: "thinking" },
        });
        p.update(sid, {
          sessionUpdate: "tool_call",
          toolCallId: "call_1",
          title: "read",
          kind: "read",
          status: "pending",
          locations: [],
          rawInput: {},
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_1",
          status: "in_progress",
          kind: "read",
          title: "read",
          locations: [{ path: "hello.txt" }],
          rawInput: { path: "hello.txt" },
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_1",
          status: "completed",
          content: [{ type: "content", content: { type: "text", text: "1: secret" } }],
        });
        p.update(sid, text(sid, "done"));
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("read it", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;

    const scheduled = ofType(events, SessionEventType.ToolCallScheduled);
    expect(scheduled).toHaveLength(1);
    expect(payload(scheduled[0]!).toolName).toBe("Read");
    expect(payload(scheduled[0]!).input.file_path).toMatch(/hello\.txt$/);
    expect(payload(ofType(events, SessionEventType.ToolCallStarted)[0]!).readOnly).toBe(true);
    const result = payload(ofType(events, SessionEventType.ToolCallResult)[0]!);
    expect(result.result).toMatchObject({ success: true, content: "1: secret" });
    // Reasoning closes before the tool row, the answer after it is a new segment.
    const kinds = ofType(events, SessionEventType.ModelStreaming).map((e) => payload(e).kind);
    expect(kinds).toEqual([
      "reasoning_start",
      "reasoning_delta",
      "reasoning_end",
      "text_start",
      "text_delta",
      "text_end",
    ]);
    expect(payload(events.at(-1)!).toolCallCount).toBe(1);
    await session.close();
  });
});

const writeCall = (p: FakePeer, sid: string) => {
  p.update(sid, {
    sessionUpdate: "tool_call",
    toolCallId: "call_w",
    title: "write",
    kind: "edit",
    status: "pending",
    locations: [],
    rawInput: {},
  });
  p.update(sid, {
    sessionUpdate: "tool_call_update",
    toolCallId: "call_w",
    status: "in_progress",
    kind: "edit",
    title: "write",
    rawInput: { path: "out.txt", content: "x" },
  });
};

const permissionParams = (sid: string) => ({
  sessionId: sid,
  toolCall: {
    toolCallId: "call_w",
    title: "out.txt",
    kind: "edit",
    status: "pending",
    locations: [{ path: "out.txt" }],
    rawInput: { path: "out.txt", content: "x" },
    content: [{ type: "diff", path: "out.txt", oldText: "", newText: "x" }],
  },
  options: [
    { optionId: "once", kind: "allow_once", name: "Allow once" },
    { optionId: "always", kind: "allow_always", name: "Always allow" },
    { optionId: "reject", kind: "reject_once", name: "Reject" },
  ],
});

/** Agent that asks permission for a write; `outcomes` records the client's answers. */
function permissionAgent(outcomes: RpcMessage[]) {
  return async (p: FakePeer, m: RpcMessage) => {
    const sid = String(m.params?.sessionId);
    writeCall(p, sid);
    const answer = await p.ask("session/request_permission", permissionParams(sid));
    outcomes.push(answer);
    const outcome = (answer.result as { outcome?: { outcome?: string; optionId?: string } })?.outcome;
    if (outcome?.outcome === "selected" && outcome.optionId !== "reject") {
      p.update(sid, {
        sessionUpdate: "tool_call_update",
        toolCallId: "call_w",
        status: "completed",
        content: [{ type: "content", content: { type: "text", text: "Created file" } }],
      });
      p.update(sid, text(sid, "done"));
      p.reply(m, promptResult());
    } else {
      p.update(sid, {
        sessionUpdate: "tool_call_update",
        toolCallId: "call_w",
        status: "failed",
        content: [{ type: "content", content: { type: "text", text: "rejected" } }],
      });
      p.reply(m, promptResult("cancelled"));
    }
  };
}

describe("opencode runtime: permissions", () => {
  it("asks the user, then allows once", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({ "session/prompt": permissionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    const requested = payload(ofType(events, SessionEventType.PermissionRequested)[0]!);
    expect(requested.requestId).toBe("opencode:tool_call_w");
    expect(requested.toolName).toBe("Write");
    expect(requested.input.content).toBe("x");

    expect(resolveOpencodeInteraction("opencode:tool_call_w", { optionId: "allow" })).toBe(true);
    if (receipt.kind === "started") await receipt.completion;

    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "once" } });
    expect(ofType(events, SessionEventType.PermissionResolved)).toHaveLength(1);
    expect(payload(events.at(-1)!).resultType).toBe("success");
    await session.close();
  });

  it("rejects: reject option, PermissionDenied, turn ends cancelled", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({ "session/prompt": permissionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    resolveOpencodeInteraction("opencode:tool_call_w", { optionId: "deny", freeText: "no thanks" });
    if (receipt.kind === "started") await receipt.completion;

    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "reject" } });
    expect(payload(ofType(events, SessionEventType.PermissionDenied)[0]!).reason).toBe("no thanks");
    expect(payload(events.at(-1)!).resultType).toBe("cancelled");
    expect(ofType(events, SessionEventType.TurnError)).toHaveLength(0);
    await session.close();
  });

  it("allow-always answers with the allow_always option", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({ "session/prompt": permissionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    resolveOpencodeInteraction("opencode:tool_call_w", { optionId: "allowAlways" });
    if (receipt.kind === "started") await receipt.completion;
    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "always" } });
    await session.close();
  });

  it("auto-allows without a dialog in full access, and edits only in guarded mode", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({ "session/prompt": permissionAgent(outcomes) });
    const { session, events } = createSession(peer);
    session.setPolicy({ agentMode: "build", autoAllow: "all" });
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(ofType(events, SessionEventType.PermissionRequested)).toHaveLength(0);
    expect(ofType(events, SessionEventType.PermissionResolved)).toHaveLength(1);
    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "once" } });

    // guarded: kind "edit" is auto-allowed too
    const outcomes2: RpcMessage[] = [];
    const peer2 = standardPeer({ "session/prompt": permissionAgent(outcomes2) });
    const second = createSession(peer2);
    second.session.setPolicy({ agentMode: "build", autoAllow: "edits" });
    const r2 = second.session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    if (r2.kind === "started") await r2.completion;
    expect(ofType(second.events, SessionEventType.PermissionRequested)).toHaveLength(0);
    await session.close();
    await second.session.close();
  });

  it("switching to full access approves a dialog that is already open", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({ "session/prompt": permissionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    session.setPolicy({ agentMode: "build", autoAllow: "all" });
    if (receipt.kind === "started") await receipt.completion;
    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "once" } });
    await session.close();
  });

  it("plan mode sets the opencode agent mode before the prompt", async () => {
    const peer = standardPeer({ "session/prompt": answering(["plan"]) });
    const { session } = createSession(peer);
    session.setPolicy({ agentMode: "plan", autoAllow: "none" });
    const receipt = session.admitPrompt("plan it", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    const modeCall = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "mode",
    );
    expect(modeCall?.params?.value).toBe("plan");
    await session.close();
  });
});

describe("opencode runtime: cancel", () => {
  it("sends session/cancel, answers the open permission as cancelled, ends cancelled", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({
      "session/prompt": async (p, m) => {
        const sid = String(m.params?.sessionId);
        writeCall(p, sid);
        // The dialog is open when the user hits stop; opencode answers the prompt as cancelled.
        const pending = p.ask("session/request_permission", permissionParams(sid));
        p.on("session/cancel", () => undefined);
        outcomes.push(await pending);
        p.reply(m, promptResult("cancelled"));
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    session.stopTurn();
    if (receipt.kind === "started") await receipt.completion;

    expect(peer.methods()).toContain("session/cancel");
    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "cancelled" } });
    expect(ofType(events, SessionEventType.PermissionDenied)).toHaveLength(1);
    const complete = payload(events.at(-1)!);
    expect(complete.resultType).toBe("cancelled");
    expect(ofType(events, SessionEventType.TurnError)).toHaveLength(0);
    await session.close();
  });
});

describe("opencode runtime: resume", () => {
  it("loads the stored session with the same cwd and drops the replayed history", async () => {
    const peer = standardPeer({ "session/prompt": answering(["new answer"]) });
    const { session, events, ids } = createSession(peer, { resume: "ses_old" });
    const receipt = session.admitPrompt("again", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;

    const load = peer.received.find((m) => m.method === "session/load")!;
    expect(load.params).toMatchObject({ sessionId: "ses_old", cwd: process.cwd(), mcpServers: [] });
    expect(peer.methods()).not.toContain("session/new");
    expect(ids).toEqual([]);
    const response = payload(events.at(-1)!).response as string;
    expect(response).toBe("new answer"); // "old answer" replay was not re-emitted
    expect(session.resumeFailed).toBe(false);
    const prompt = peer.received.find((m) => m.method === "session/prompt")!;
    expect(prompt.params?.sessionId).toBe("ses_old");
    await session.close();
  });

  it("falls back to a fresh session when session/load fails and flags the lost context", async () => {
    const peer = standardPeer({
      "session/load": (p, m) => p.fail(m, -32602, "session not found"),
      "session/prompt": answering(["fresh"]),
    });
    const { session, ids } = createSession(peer, { resume: "ses_gone" });
    const receipt = session.admitPrompt("again", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).toContain("session/new");
    expect(session.resumeFailed).toBe(true);
    expect(ids).toEqual(["ses_fake1"]);
    await session.close();
  });

  it("restarts a process that died between turns with session/load", async () => {
    const peer = standardPeer({ "session/prompt": answering(["a"]) });
    const { session } = createSession(peer);
    const first = session.admitPrompt("one", { traceContext, model: FREE_MODEL });
    if (first.kind === "started") await first.completion;
    peer.exit("opencode exited with code 1"); // crash while idle
    await new Promise((resolve) => setTimeout(resolve, 10));
    const second = session.admitPrompt("two", { traceContext, model: FREE_MODEL });
    if (second.kind === "started") await second.completion;
    expect(peer.spawns).toHaveLength(2);
    expect(peer.methods().filter((m) => m === "session/load")).toHaveLength(1);
    await session.close();
  });
});

describe("opencode runtime: errors", () => {
  it("maps 'Model is unavailable' to fungu.opencode.modelUnavailable", async () => {
    const peer = standardPeer({
      "session/prompt": (p, m) => p.fail(m, -32603, "Upstream request failed: Model is unavailable."),
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    const error = payload(ofType(events, SessionEventType.TurnError)[0]!).error;
    expect(error.code).toBe("fungu.opencode.modelUnavailable");
    expect(error.retryable).toBe(true);
    expect(payload(events.at(-1)!).resultType).toBe("error_during_execution");
    await session.close();
  });

  it("reports opencode not installed without retry", async () => {
    const events: SessionEvent[] = [];
    const session = new OpencodeAcpSession({
      sessionId,
      workingDirectory: process.cwd(),
      start: async () => {
        throw new OpencodeNotInstalledError();
      },
      traceContext,
      appendEvent: async (event) => {
        events.push(event);
      },
      readProjection: async () => ({}) as never,
      logger,
    });
    const receipt = session.admitPrompt("hi", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    const error = payload(ofType(events, SessionEventType.TurnError)[0]!).error;
    expect(error.code).toBe("fungu.opencode.notInstalled");
    expect(error.retryable).toBe(false);
    await session.close();
  });

  it("an unexpected process exit mid-turn ends the turn with an error", async () => {
    const peer = standardPeer({
      "session/prompt": (p) => {
        p.exit("opencode exited with code 3");
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(payload(ofType(events, SessionEventType.TurnError)[0]!).error.code).toBe(
      "fungu.opencode.processExited",
    );
    await session.close();
  });
});

function createController(peer: FakePeer) {
  const events: SessionEvent[] = [];
  const controller = createOpencodeController(
    {
      sessionId,
      workingDirectory: process.cwd(),
      traceContext,
      appendEvent: async (event) => {
        events.push(event);
      },
      readProjection: async () => ({}) as never,
      logger,
    },
    { start: peer.start },
  );
  return { controller, events };
}

const selection = { providerId: "opencode-acp", modelId: FREE_MODEL };
const queueIntent = { requestedDelivery: "queue", queueItemId: "q_1" } as never;

/** Agent whose prompt only ends when `release()` runs (or when cancelled). */
function gatedAgent() {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let cancelled = false;
  return {
    release: () => release(),
    wasCancelled: () => cancelled,
    prompts: [] as string[],
    handlers(self: { prompts: string[] }) {
      return {
        "session/prompt": async (p: FakePeer, m: RpcMessage) => {
          const sid = String(m.params?.sessionId);
          const blocks = m.params?.prompt as Array<{ text: string }>;
          self.prompts.push(blocks[0]!.text);
          if (self.prompts.length === 1) {
            await Promise.race([
              gate,
              new Promise<void>((resolve) =>
                p.on("session/cancel", () => {
                  cancelled = true;
                  resolve();
                }),
              ),
            ]);
          }
          p.update(sid, text(sid, `answer ${self.prompts.length}`));
          p.reply(m, promptResult(cancelled && self.prompts.length === 1 ? "cancelled" : "end_turn"));
        },
      };
    },
  };
}

describe("opencode controller", () => {
  it("handles only its provider id", () => {
    const { controller } = createController(standardPeer());
    expect(controller.handles({ providerId: "opencode-acp" })).toBe(true);
    expect(controller.handles({ providerId: "claude-cli" })).toBe(false);
    expect(controller.handles(undefined)).toBe(false);
  });

  it("queues while busy, announces TurnSteerQueued, drains FIFO with TurnSteerDrained first", async () => {
    const agent = gatedAgent();
    const peer = standardPeer(agent.handlers(agent));
    const { controller, events } = createController(peer);

    const first = await controller.admit("first", selection, undefined, { traceContext });
    expect(first.kind).toBe("started");
    await until(() => ofType(events, SessionEventType.TurnStarted).length === 1, "first start");
    await until(() => agent.prompts.length === 1, "first prompt at the agent");

    const second = await controller.admit("second", selection, undefined, {
      traceContext,
      intent: queueIntent,
    });
    expect(second.kind).toBe("queued");
    expect(controller.ownsPendingInput("q_1")).toBe(true);
    expect(ofType(events, SessionEventType.TurnSteerQueued)).toHaveLength(1);

    agent.release();
    if (first.kind === "started") await first.completion;
    await until(() => ofType(events, SessionEventType.TurnComplete).length === 2, "drained turn done");

    const order = types(events).filter((t) =>
      [
        SessionEventType.TurnStarted,
        SessionEventType.TurnSteerQueued,
        SessionEventType.TurnSteerDrained,
        SessionEventType.TurnComplete,
      ].includes(t as SessionEventType),
    );
    expect(order).toEqual([
      SessionEventType.TurnStarted,
      SessionEventType.TurnSteerQueued,
      SessionEventType.TurnComplete,
      SessionEventType.TurnSteerDrained,
      SessionEventType.TurnStarted,
      SessionEventType.TurnComplete,
    ]);
    expect(agent.prompts).toEqual(["first", "second"]);
    expect(controller.ownsPendingInput("q_1")).toBe(false);
    await controller.close();
  });

  it("discardPendingInput removes a held item and emits TurnSteerDiscarded", async () => {
    const agent = gatedAgent();
    const peer = standardPeer(agent.handlers(agent));
    const { controller, events } = createController(peer);
    const first = await controller.admit("first", selection, undefined, { traceContext });
    await until(() => agent.prompts.length === 1, "first prompt at the agent");
    await controller.admit("second", selection, undefined, { traceContext, intent: queueIntent });

    expect(await controller.discardPendingInput("q_1")).toBe(true);
    expect(controller.ownsPendingInput("q_1")).toBe(false);
    expect(ofType(events, SessionEventType.TurnSteerDiscarded)).toHaveLength(1);
    expect(await controller.discardPendingInput("q_1")).toBe(false);

    agent.release();
    if (first.kind === "started") await first.completion;
    expect(agent.prompts).toEqual(["first"]);
    await controller.close();
  });

  it("send-now stops the running turn (session/cancel) and then starts the new prompt", async () => {
    const agent = gatedAgent();
    const peer = standardPeer(agent.handlers(agent));
    const { controller, events } = createController(peer);
    const first = await controller.admit("first", selection, undefined, { traceContext });
    await until(() => agent.prompts.length === 1, "first prompt at the agent");

    const second = await controller.admit("second", selection, undefined, { traceContext });
    expect(second.kind).toBe("started");
    if (first.kind === "started") await first.completion;
    if (second.kind === "started") await second.completion;

    expect(agent.wasCancelled()).toBe(true);
    const results = ofType(events, SessionEventType.TurnComplete).map((e) => payload(e).resultType);
    expect(results).toEqual(["cancelled", "success"]);
    await controller.close();
  });
});

describe("CONFIG_OPTIONS fixture", () => {
  it("offers a paid model so the free filter is really exercised", () => {
    const model = CONFIG_OPTIONS.find((o) => o.id === "model")!;
    expect(model.options.some((o) => o.value === PAID_MODEL)).toBe(true);
  });
});
