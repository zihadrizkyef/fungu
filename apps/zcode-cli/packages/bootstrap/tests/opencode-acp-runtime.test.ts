// Fungu: opencode lewat ACP (docs/fungu/opencode-subscription.md). `opencode acp` dimock oleh
// peer ACP tiruan (opencode-acp-fake-peer.ts); tidak ada proses nyata.
// Cakupan T6: pong (stream teks), tolak model non-gratis, galat model/proses/tidak terpasang.
import { describe, expect, it } from "vitest";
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

describe("CONFIG_OPTIONS fixture", () => {
  it("offers a paid model so the free filter is really exercised", () => {
    const model = CONFIG_OPTIONS.find((o) => o.id === "model")!;
    expect(model.options.some((o) => o.value === PAID_MODEL)).toBe(true);
  });
});
