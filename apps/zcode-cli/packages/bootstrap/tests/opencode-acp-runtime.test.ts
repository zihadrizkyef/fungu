// Fungu: opencode lewat ACP (docs/fungu/opencode-subscription.md). `opencode acp` dimock oleh
// peer ACP tiruan (opencode-acp-fake-peer.ts); tidak ada proses nyata.
// Cakupan T6: pong (stream teks), tolak model non-gratis, galat model/proses/tidak terpasang.
// Cakupan T7: pemetaan tool (`Read`/`Edit`/`Write`/`Bash`/`Grep`/`WebFetch`) + path absolut.
import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import { OpencodeNotInstalledError } from "@zcode/shared/opencode/node";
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

function createSession(peer: FakePeer) {
  const events: SessionEvent[] = [];
  const ids: string[] = [];
  const session = new OpencodeAcpSession({
    sessionId,
    workingDirectory: process.cwd(),
    start: peer.start,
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

  it("skips the model switch when the current model is already the requested free one", async () => {
    const peer = standardPeer({
      "session/new": (p, m) =>
        p.reply(m, {
          sessionId: "ses_fake1",
          configOptions: CONFIG_OPTIONS.map((option) =>
            option.id === "model" ? { ...option, currentValue: FREE_MODEL } : option,
          ),
        }),
      "session/prompt": answering(["ok"]),
    });
    const { session } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).not.toContain("session/set_config_option");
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

describe("opencode runtime: tools (T7)", () => {
  it("defers the tool row until the input exists and maps read to Read with an absolute path", async () => {
    const peer = standardPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, {
          sessionUpdate: "agent_thought_chunk",
          messageId: "msg_1:reasoning:0",
          content: { type: "text", text: "thinking" },
        });
        // v2.4.3: announced before the input exists (`rawInput` is empty at this point).
        p.update(sid, {
          sessionUpdate: "tool_call",
          toolCallId: "call_r",
          name: "read",
          title: "read",
          kind: "read",
          status: "pending",
          locations: [],
          rawInput: {},
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_r",
          status: "in_progress",
          name: "read",
          kind: "read",
          title: "read",
          locations: [{ path: "hello.txt" }],
          rawInput: { path: "hello.txt" },
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_r",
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
    expect(payload(scheduled[0]!).input.file_path).toBe(resolve(process.cwd(), "hello.txt"));
    expect(payload(ofType(events, SessionEventType.ToolCallStarted)[0]!).readOnly).toBe(true);
    const result = payload(ofType(events, SessionEventType.ToolCallResult)[0]!);
    expect(result.result).toMatchObject({ success: true, content: "1: secret" });
    expect(payload(events.at(-1)!).toolCallCount).toBe(1);
    // The tool is announced only after `reasoning_end` (input available), and the answer after
    // the result starts a new text segment.
    const streamingKinds = ofType(events, SessionEventType.ModelStreaming).map((e) => payload(e).kind);
    expect(streamingKinds).toEqual([
      "reasoning_start",
      "reasoning_delta",
      "reasoning_end",
      "text_start",
      "text_delta",
      "text_end",
    ]);
    const allTypes = types(events);
    expect(allTypes.indexOf(SessionEventType.ToolCallScheduled)).toBe(
      allTypes.indexOf(SessionEventType.ToolCallStarted) - 1,
    );
    expect(allTypes.indexOf(SessionEventType.ToolCallScheduled)).toBeLessThan(
      allTypes.indexOf(SessionEventType.ToolCallResult),
    );
    expect(payload(events[allTypes.indexOf(SessionEventType.ToolCallScheduled)]!).toolName).toBe(
      "Read",
    );
    await session.close();
  });

  it("maps edit, write, execute, search and fetch inputs to the Fungu tools", async () => {
    const calls: Array<[string, string, string, Record<string, unknown>]> = [
      ["call_e", "edit", "edit", { path: "src/a.ts", oldString: "a", newString: "b" }],
      ["call_w", "write", "edit", { path: "src/new.ts", content: "hello" }],
      ["call_x", "bash", "execute", { command: "echo hi" }],
      ["call_s", "grep", "search", { pattern: "needle", path: "src" }],
      ["call_f", "webfetch", "fetch", { url: "https://example.com" }],
    ];
    const peer = standardPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        for (const [id, name, kind, rawInput] of calls) {
          p.update(sid, {
            sessionUpdate: "tool_call",
            toolCallId: id,
            name,
            title: name,
            kind,
            status: "pending",
            locations: [],
            rawInput: {},
          });
          p.update(sid, {
            sessionUpdate: "tool_call_update",
            toolCallId: id,
            status: "in_progress",
            name,
            kind,
            title: name,
            rawInput,
          });
          p.update(sid, {
            sessionUpdate: "tool_call_update",
            toolCallId: id,
            status: "completed",
            content: [{ type: "content", content: { type: "text", text: "ok" } }],
          });
        }
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("do things", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;

    const scheduled = ofType(events, SessionEventType.ToolCallScheduled);
    expect(scheduled.map((e) => payload(e).toolName)).toEqual([
      "Edit",
      "Write",
      "Bash",
      "Grep",
      "WebFetch",
    ]);
    const cwd = process.cwd();
    expect(payload(scheduled[0]!).input).toMatchObject({
      file_path: resolve(cwd, "src/a.ts"),
      old_string: "a",
      new_string: "b",
    });
    expect(payload(scheduled[1]!).input).toMatchObject({
      file_path: resolve(cwd, "src/new.ts"),
      content: "hello",
    });
    expect(payload(scheduled[1]!).input).not.toHaveProperty("old_string");
    expect(payload(scheduled[2]!).input).toMatchObject({ command: "echo hi" });
    expect(payload(scheduled[3]!).input).toMatchObject({ path: resolve(cwd, "src") });
    expect(payload(scheduled[4]!).input).toMatchObject({ url: "https://example.com" });
    expect(ofType(events, SessionEventType.ToolCallResult)).toHaveLength(calls.length);
    expect(payload(events.at(-1)!).toolCallCount).toBe(calls.length);
    await session.close();
  });
});

describe("CONFIG_OPTIONS fixture", () => {
  it("offers a paid model so the free filter is really exercised", () => {
    const model = CONFIG_OPTIONS.find((o) => o.id === "model")!;
    expect(model.options.some((o) => o.value === PAID_MODEL)).toBe(true);
  });
});
