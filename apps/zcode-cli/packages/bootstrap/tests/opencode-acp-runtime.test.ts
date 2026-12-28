// Fungu: opencode lewat ACP (docs/fungu/opencode-subscription.md). `opencode acp` dimock oleh
// peer ACP tiruan (opencode-acp-fake-peer.ts); tidak ada proses nyata.
// Cakupan T6: pong (stream teks), tolak model non-gratis, galat model/proses/tidak terpasang.
// Cakupan T7: pemetaan tool (`Read`/`Edit`/`Write`/`Bash`/`Grep`/`WebFetch`) + path absolut.
// Cakupan T8: izin (dialog/auto-allow/jawaban ACP) + mode (ask, guarded, full access, plan).
import { CHAT_IMAGE_HINT } from "@zcode/shared/chat-image-hint";
import { describe, expect, it, vi } from "vitest";
import { resolve } from "node:path";
import {
  SessionEventType,
  type Logger,
  type MessageWithParts,
  type SessionEvent,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import { OpencodeNotInstalledError } from "@zcode/shared/opencode/node";
import { createOpencodeController } from "../src/opencode-acp-runtime/controller.js";
import {
  buildOpencodeCatchUp,
  buildOpencodeRuntimeCatchUp,
} from "../src/opencode-acp-runtime/contextCatchUp.js";
import { resolveOpencodeInteraction } from "../src/opencode-acp-runtime/interactionBridge.js";
import { OpencodeAcpSession } from "../src/opencode-acp-runtime/opencodeSession.js";
import {
  CONFIG_OPTIONS,
  FREE_MODEL,
  PAID_MODEL,
  REPLAYED_ANSWER,
  REPLAYED_QUESTION,
  permissionParams,
  replayHistory,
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

function createSession(peer: FakePeer, extra: { resume?: string } = {}) {
  const events: SessionEvent[] = [];
  const ids: string[] = [];
  const session = new OpencodeAcpSession({
    sessionId,
    workingDirectory: process.cwd(),
    resumeSessionId: extra.resume ?? null,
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
const until = async (check: () => boolean, label: string): Promise<void> => {
  for (let i = 0; i < 400; i += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`timed out waiting for ${label}`);
};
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
  it("streams an answer in event order and stores the opencode session id", async () => {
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

  it("keeps opencode's active model when no model is given", async () => {
    const peer = standardPeer({ "session/prompt": answering(["ok"]) });
    const { session } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    // Default opencode sendiri (`opencode-go/beam-contributor`) kini ikut ditawarkan, jadi tidak
    // perlu berpindah model: yang aktif dipakai apa adanya.
    expect(peer.methods()).not.toContain("session/set_config_option");
    await session.close();
  });

  it("accepts a paid model opencode reports (billing belongs to the user's opencode)", async () => {
    const peer = standardPeer({ "session/prompt": answering(["ok"]) });
    const { session } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, model: PAID_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    const setModel = peer.received.find((m) => m.method === "session/set_config_option")!;
    expect(setModel.params).toMatchObject({ configId: "model", value: PAID_MODEL });
    expect(peer.methods()).toContain("session/prompt");
    await session.close();
  });

  it("refuses a model outside opencode's list with fungu.opencode.modelNotFound", async () => {
    const peer = standardPeer({ "session/prompt": answering(["no"]) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, model: "opencode/not-listed" });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).not.toContain("session/prompt");
    expect(payload(ofType(events, SessionEventType.TurnError)[0]!).error.code).toBe(
      "fungu.opencode.modelNotFound",
    );
    await session.close();
  });

  it("skips the model switch when the current model is already the requested one", async () => {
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
  it("applies the composer effort after the model, only when the model offers it", async () => {
    const effortCalls = async (effort: string) => {
      const peer = standardPeer({ "session/prompt": answering(["ok"]) });
      const { session } = createSession(peer);
      const receipt = session.admitPrompt("hi", { traceContext, model: PAID_MODEL, effort });
      if (receipt.kind === "started") await receipt.completion;
      await session.close();
      return peer.received
        .filter((m) => m.method === "session/set_config_option")
        .map((m) => [m.params?.configId, m.params?.value]);
    };

    expect(await effortCalls("high")).toEqual([
      ["model", PAID_MODEL],
      ["effort", "high"],
    ]);
    // Pilihan lama dari model lain tidak boleh menggagalkan giliran.
    expect(await effortCalls("xhigh")).toEqual([["model", PAID_MODEL]]);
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

/**
 * Agent that asks permission for one tool call and reports the client's ACP answer.
 * `kind` = `edit` (default) or `execute` (shell); the default tool call is an `edit` write.
 */
function permissionAgent(
  outcomes: RpcMessage[],
  kind: "edit" | "execute" = "edit",
) {
  const toolCall =
    kind === "execute"
      ? {
          toolCallId: "call_x",
          title: "echo hi",
          kind: "execute",
          status: "pending",
          locations: [],
          rawInput: { command: "echo hi" },
        }
      : undefined;
  return async (p: FakePeer, m: RpcMessage) => {
    const sid = String(m.params?.sessionId);
    const answer = await p.ask(
      "session/request_permission",
      toolCall ? permissionParams(sid, toolCall) : permissionParams(sid),
    );
    outcomes.push(answer);
    const outcome = (answer.result as { outcome?: { outcome?: string; optionId?: string } })?.outcome;
    const allowed = outcome?.outcome === "selected" && outcome.optionId !== "reject";
    p.reply(m, promptResult(allowed ? "end_turn" : "cancelled"));
  };
}

describe("opencode runtime: permissions (T8)", () => {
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

  it("rejects: reject option, PermissionDenied, turn ends cancelled (not an error)", async () => {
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

  it("auto-allows without a dialog in full access", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({ "session/prompt": permissionAgent(outcomes) });
    const { session, events } = createSession(peer);
    session.setPolicy({ agentMode: "build", autoAllow: "all" });
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(ofType(events, SessionEventType.PermissionRequested)).toHaveLength(0);
    expect(ofType(events, SessionEventType.PermissionResolved)).toHaveLength(1);
    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "once" } });
    await session.close();
  });

  it("guarded mode auto-allows edits but still asks for shell", async () => {
    const editOutcomes: RpcMessage[] = [];
    const editPeer = standardPeer({ "session/prompt": permissionAgent(editOutcomes) });
    const edit = createSession(editPeer);
    edit.session.setPolicy({ agentMode: "build", autoAllow: "edits" });
    const editReceipt = edit.session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    if (editReceipt.kind === "started") await editReceipt.completion;
    expect(ofType(edit.events, SessionEventType.PermissionRequested)).toHaveLength(0);
    expect(editOutcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "once" } });

    const shellOutcomes: RpcMessage[] = [];
    const shellPeer = standardPeer({ "session/prompt": permissionAgent(shellOutcomes, "execute") });
    const shell = createSession(shellPeer);
    shell.session.setPolicy({ agentMode: "build", autoAllow: "edits" });
    const shellReceipt = shell.session.admitPrompt("run it", { traceContext, model: FREE_MODEL });
    await until(
      () => ofType(shell.events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested (shell)",
    );
    resolveOpencodeInteraction("opencode:tool_call_x", { optionId: "allow" });
    if (shellReceipt.kind === "started") await shellReceipt.completion;
    expect(shellOutcomes[0]?.result).toEqual({ outcome: { outcome: "selected", optionId: "once" } });
    await edit.session.close();
    await shell.session.close();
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

  it("stop answers the open permission as cancelled and ends the turn cancelled", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardPeer({ "session/prompt": permissionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("write", { traceContext, model: FREE_MODEL });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    session.stopTurn();
    if (receipt.kind === "started") await receipt.completion;
    expect(outcomes[0]?.result).toEqual({ outcome: { outcome: "cancelled" } });
    expect(payload(events.at(-1)!).resultType).toBe("cancelled");
    expect(ofType(events, SessionEventType.TurnError)).toHaveLength(0);
    await session.close();
  });
});

const selection = { providerId: "opencode-acp", modelId: FREE_MODEL };

/** v4 admission intent; `queueItemId` becomes the pending input id the queue owns. */
const turnIntent = (
  requestedDelivery: "startNow" | "queue" | "guide",
  queueItemId: string,
) =>
  ({
    sourceCommandId: `cmd_${queueItemId}`,
    queueItemId,
    clientId: "cli",
    kind: "sendText",
    admissionSeq: 2,
    admittedAt: Date.now(),
    requestedDelivery,
    admittedDelivery: requestedDelivery,
  }) as never;

function createController(peer: FakePeer, sessionStore?: SessionStorePort) {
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
      ...(sessionStore ? { sessionStore } : {}),
    },
    { start: peer.start },
  );
  return { controller, events };
}

/** In-memory store: fixed history for catch-up plus captured writes (no schema work). */
function memoryStore(history: readonly MessageWithParts[] = []) {
  type Entry = { id: string; sessionID: SessionId; type: string; data: Record<string, unknown> };
  const entries: Entry[] = [];
  const savedMessages: Array<Record<string, unknown>> = [];
  const savedParts: Array<Record<string, unknown>> = [];
  const store = {
    messages: async () => [...history],
    saveMessage: async (message: Record<string, unknown>) => {
      savedMessages.push(message);
    },
    savePart: async (part: Record<string, unknown>) => {
      savedParts.push(part);
    },
    saveSessionEntry: async (entry: Entry) => {
      const index = entries.findIndex((item) => item.id === entry.id);
      if (index >= 0) entries[index] = entry;
      else entries.push(entry);
    },
    sessionEntries: async ({ type }: { type?: string }) =>
      entries.filter((entry) => !type || entry.type === type),
  } as unknown as SessionStorePort;
  return { store, entries, savedMessages, savedParts };
}

let messageSeq = 0;
/** One stored transcript message, `agent` = who answered (`opencode-acp`, runtime, `claude-cli`). */
function storedMessage(
  agent: string,
  role: "user" | "assistant",
  text: string,
  created = ++messageSeq,
): MessageWithParts {
  const id = `msg_store_${messageSeq}`;
  return {
    info: {
      id,
      sessionID: sessionId,
      role,
      time: { created },
      agent,
      semantics: {
        origin: role === "user" ? "real_user" : "agent_runtime",
        kind: role === "user" ? "user_prompt" : "assistant_response",
        uiVisibility: "visible",
        providerVisibility: "visible",
        transcriptVisibility: "visible",
      },
    },
    parts: [{ id: `prt_store_${messageSeq}`, sessionID: sessionId, messageID: id, type: "text", text }],
  } as unknown as MessageWithParts;
}

/** The prompt text opencode received (catch-up block and input share the first text block). */
const rawPromptText = (message: RpcMessage): string =>
  (message.params?.prompt as Array<{ text?: string }> | undefined)?.[0]?.text ?? "";

/** Tanpa petunjuk gambar yang menumpang di prompt pertama tiap proses (diuji terpisah). */
const promptTextOf = (message: RpcMessage): string =>
  rawPromptText(message).replace(/^<fungu_display_hint>.*?<\/fungu_display_hint>\n\n/s, "");

describe("ACP: petunjuk gambar di chat", () => {
  it("menyisipkannya sekali per proses dan melewati slash command", async () => {
    const peer = standardPeer({ "session/prompt": answering(["ok"]) });
    const { session } = createSession(peer);
    for (const input of ["/init", "satu", "dua"]) {
      const receipt = session.admitPrompt(input, { traceContext, model: FREE_MODEL });
      if (receipt.kind === "started") await receipt.completion;
    }
    const sent = peer.received.filter((m) => m.method === "session/prompt").map(rawPromptText);
    expect(sent).toEqual(["/init", `<fungu_display_hint>${CHAT_IMAGE_HINT}</fungu_display_hint>\n\nsatu`, "dua"]);
    await session.close();
  });
});

describe("opencode runtime: stop (T9 scenario 6)", () => {
  it("kills the process tree when opencode ignores session/cancel after 5 seconds", async () => {
    vi.useFakeTimers();
    try {
      let prompts = 0;
      const peer = standardPeer({
        "session/prompt": (_p, m) => {
          prompts += 1;
          // First prompt ignores `session/cancel` (no reply); the second answers normally.
          if (prompts === 2) _p.reply(m, promptResult());
        },
      });
      const { session, events } = createSession(peer);

      const receipt = session.admitPrompt("write a long essay", {
        traceContext,
        model: FREE_MODEL,
      });
      for (let i = 0; i < 100 && !peer.methods().includes("session/prompt"); i += 1) {
        await vi.advanceTimersByTimeAsync(1);
      }
      expect(peer.methods()).toContain("session/prompt");

      session.stopTurn();
      expect(peer.methods()).toContain("session/cancel");
      await vi.advanceTimersByTimeAsync(4_900);
      expect(peer.killed).toBe(0);
      // Bug: prompt tertahan tanpa jawaban; setelah 5 detik pohon proses dibunuh.
      await vi.advanceTimersByTimeAsync(200);
      expect(peer.killed).toBe(1);
      if (receipt.kind === "started") await receipt.completion;
      expect(payload(events.at(-1)!).resultType).toBe("cancelled");
      expect(ofType(events, SessionEventType.TurnError)).toHaveLength(0);

      // Giliran berikutnya memulai proses baru dan tetap bisa dipakai.
      const again = session.admitPrompt("try again", { traceContext, model: FREE_MODEL });
      for (let i = 0; i < 100 && prompts < 2; i += 1) {
        await vi.advanceTimersByTimeAsync(1);
      }
      expect(peer.spawns).toHaveLength(2);
      expect(promptTextOf(peer.received.filter((m) => m.method === "session/prompt").at(-1)!)).toBe(
        "try again",
      );
      if (again.kind === "started") await again.completion;
      expect(payload(events.at(-1)!).resultType).toBe("success");
      await session.close();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("opencode runtime: queue & send-now (T9 scenario 8)", () => {
  it("holds a follow-up, announces TurnSteerQueued, then drains it after the turn ends", async () => {
    const prompts: RpcMessage[] = [];
    const peer = standardPeer({
      "session/prompt": (_p, m) => {
        prompts.push(m);
      },
    });
    const { controller, events } = createController(peer);

    const first = await controller.admit("pertama", selection, undefined, { traceContext });
    expect(first.kind).toBe("started");
    await until(() => prompts.length === 1, "first prompt");

    const held = await controller.admit("kedua", selection, undefined, {
      traceContext,
      intent: turnIntent("queue", "q2"),
    });
    expect(held.kind).toBe("queued");
    if (held.kind === "queued") expect(held.queueLength).toBe(1);
    expect(controller.ownsPendingInput("q2")).toBe(true);
    await until(
      () => ofType(events, SessionEventType.TurnSteerQueued).length === 1,
      "TurnSteerQueued",
    );

    peer.reply(prompts[0]!, promptResult());
    await until(() => prompts.length === 2, "drained prompt");

    const drainedIndex = events.findIndex(
      (event) => event.type === SessionEventType.TurnSteerDrained,
    );
    expect(drainedIndex).toBeGreaterThanOrEqual(0);
    const turnStarts = ofType(events, SessionEventType.TurnStarted);
    expect(turnStarts).toHaveLength(2);
    const secondStart = events.lastIndexOf(turnStarts[1]!);
    expect(secondStart).toBeGreaterThan(drainedIndex);
    expect(promptTextOf(prompts[1]!)).toBe("kedua");
    const drained = payload(ofType(events, SessionEventType.TurnSteerDrained)[0]!);
    expect(drained.drainedInputs[0]).toMatchObject({ text: "kedua", delivery: "queue" });
    expect(payload(turnStarts[1]!).messageId).toBe(drained.drainedInputs[0].messageId);
    expect(controller.ownsPendingInput("q2")).toBe(false);

    peer.reply(prompts[1]!, promptResult());
    await until(() => ofType(events, SessionEventType.TurnComplete).length === 2, "two turns");
    await controller.close();
  });

  it("discards a held item so it never runs", async () => {
    const prompts: RpcMessage[] = [];
    const peer = standardPeer({
      "session/prompt": (_p, m) => {
        prompts.push(m);
      },
    });
    const { controller, events } = createController(peer);
    await controller.admit("pertama", selection, undefined, { traceContext });
    await until(() => prompts.length === 1, "first prompt");

    await controller.admit("kedua", selection, undefined, {
      traceContext,
      intent: turnIntent("queue", "q2"),
    });
    await controller.admit("ketiga", selection, undefined, {
      traceContext,
      intent: turnIntent("queue", "q3"),
    });
    expect(await controller.discardPendingInput("q2")).toBe(true);
    expect(controller.ownsPendingInput("q2")).toBe(false);
    await until(
      () => ofType(events, SessionEventType.TurnSteerDiscarded).length === 1,
      "TurnSteerDiscarded",
    );

    peer.reply(prompts[0]!, promptResult());
    await until(() => prompts.length === 2, "drained prompt");
    expect(promptTextOf(prompts[1]!)).toBe("ketiga");
    peer.reply(prompts[1]!, promptResult());
    await until(() => ofType(events, SessionEventType.TurnComplete).length === 2, "two turns");
    expect(events.map((event) => payload(event).response)).not.toContain("kedua");
    await controller.close();
  });

  it("send-now stops the running turn (session/cancel) and starts the new prompt", async () => {
    const prompts: RpcMessage[] = [];
    let current: RpcMessage | null = null;
    const peer = standardPeer({
      "session/prompt": (_p, m) => {
        prompts.push(m);
        current = m;
      },
      // Real opencode ends the in-flight prompt as cancelled after `session/cancel`.
      "session/cancel": (p) => {
        if (!current) return;
        p.reply(current, promptResult("cancelled"));
        current = null;
      },
    });
    const { controller, events } = createController(peer);
    const first = await controller.admit("pertama", selection, undefined, { traceContext });
    await until(() => prompts.length === 1, "first prompt");

    const pendingStart = controller.admit("kirim sekarang", selection, undefined, {
      traceContext,
      intent: turnIntent("startNow", "q4"),
    });
    await until(() => prompts.length === 2, "second prompt");
    const started = await pendingStart;
    expect(started.kind).toBe("started");
    expect(peer.methods()).toContain("session/cancel");
    expect(promptTextOf(prompts[1]!)).toBe("kirim sekarang");

    const completed = ofType(events, SessionEventType.TurnComplete);
    expect(completed[0] && payload(completed[0]).resultType).toBe("cancelled");
    expect(payload(ofType(events, SessionEventType.TurnStarted)[1]!).input).toBe("kirim sekarang");
    peer.reply(prompts[1]!, promptResult());
    if (first.kind === "started") await first.completion;
    await until(() => ofType(events, SessionEventType.TurnComplete).length === 2, "two turns");
    await controller.close();
  });

  it("treats a guide delivery while busy as a queue item (no mid-turn steering)", async () => {
    const prompts: RpcMessage[] = [];
    const peer = standardPeer({
      "session/prompt": (_p, m) => {
        prompts.push(m);
      },
    });
    const { controller, events } = createController(peer);
    await controller.admit("pertama", selection, undefined, { traceContext });
    await until(() => prompts.length === 1, "first prompt");

    const guided = await controller.admit("arahkan", selection, undefined, {
      traceContext,
      intent: turnIntent("guide", "q5"),
    });
    expect(guided.kind).toBe("queued");
    expect(controller.ownsPendingInput("q5")).toBe(true);
    expect(prompts).toHaveLength(1);
    await controller.close();
  });
});

describe("opencode runtime: resume (T10 scenario 7)", () => {
  it("loads the stored session with the same cwd and drops the replayed history", async () => {
    const peer = standardPeer({
      "session/load": (p, m) => {
        replayHistory(p, String(m.params?.sessionId));
        p.reply(m, { configOptions: CONFIG_OPTIONS });
      },
      "session/prompt": answering(["new answer"]),
    });
    const { session, events, ids } = createSession(peer, { resume: "ses_old" });
    const receipt = session.admitPrompt("again", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;

    const load = peer.received.find((m) => m.method === "session/load")!;
    expect(load.params).toMatchObject({
      sessionId: "ses_old",
      cwd: process.cwd(),
      mcpServers: [],
    });
    expect(peer.methods()).not.toContain("session/new");
    expect(ids).toEqual([]);
    const response = payload(events.at(-1)!).response as string;
    // Replay di v2.4.3 benar-benar dikirim, tetapi Fungu sudah punya transkrip: jangan digandakan.
    expect(response).toBe("new answer");
    expect(response).not.toContain(REPLAYED_QUESTION);
    expect(response).not.toContain(REPLAYED_ANSWER);
    // Hanya 3 event streaming dari jawaban baru (text_start/delta/end); replay tidak masuk.
    expect(
      ofType(events, SessionEventType.ModelStreaming).map((event) => payload(event).delta),
    ).not.toContain(REPLAYED_ANSWER);
    expect(session.resumeFailed).toBe(false);
    const prompt = peer.received.find((m) => m.method === "session/prompt")!;
    expect(prompt.params?.sessionId).toBe("ses_old");
    await session.close();
  });

  it("falls back to a fresh session when session/load fails (-32602 session not found)", async () => {
    const peer = standardPeer({
      "session/load": (p, m) => p.fail(m, -32602, "Invalid params: session not found: ses_gone"),
      "session/prompt": answering(["fresh"]),
    });
    const { session, events, ids } = createSession(peer, { resume: "ses_gone" });
    const receipt = session.admitPrompt("again", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).toContain("session/new");
    expect(session.resumeFailed).toBe(true);
    expect(ids).toEqual(["ses_fake1"]);
    expect(payload(events.at(-1)!).resultType).toBe("success");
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

  it("stores the opencode session id after session/new and reuses it on a new process", async () => {
    const memory = memoryStore();
    const peer = standardPeer({ "session/prompt": answering(["ok"]) });
    const first = createController(peer, memory.store);
    const firstTurn = await first.controller.admit("satu", selection, undefined, { traceContext });
    if (firstTurn.kind === "started") await firstTurn.completion;
    // Sesi juga menulis entry `runtime/model_selection`; cari entry id sesi secara spesifik.
    await until(
      () => memory.entries.some((entry) => entry.type === "fungu:opencode-session-id"),
      "stored opencode session id",
    );
    expect(
      memory.entries.find((entry) => entry.type === "fungu:opencode-session-id")!.data
        .opencodeSessionId,
    ).toBe("ses_fake1");
    await first.controller.close();

    // Proses baru (sesi dibuka ulang): id tersimpan dipakai lewat session/load, bukan session/new.
    const second = createController(peer, memory.store);
    const secondTurn = await second.controller.admit("dua", selection, undefined, { traceContext });
    if (secondTurn.kind === "started") await secondTurn.completion;
    const load = peer.received.filter((m) => m.method === "session/load");
    expect(load).toHaveLength(1);
    expect(load[0]!.params).toMatchObject({ sessionId: "ses_fake1", cwd: process.cwd() });
    expect(peer.methods().filter((m) => m === "session/new")).toHaveLength(1);
    await second.controller.close();
  });
});

describe("opencode runtime: cross-engine catch-up (T10)", () => {
  it("gives opencode the turns another engine answered after its last message", async () => {
    const history = [
      storedMessage("opencode-acp", "user", "ingat SAYA", 10),
      storedMessage("opencode-acp", "assistant", "SAYA dicatat", 11),
      storedMessage("build", "user", "ingat WARNA", 20),
      storedMessage("build", "assistant", "WARNA dicatat", 21),
    ];
    const block = await buildOpencodeCatchUp(memoryStore(history).store, sessionId);
    expect(block).toContain("<conversation_catch_up>");
    expect(block).toContain("[User]\ningat WARNA");
    expect(block).toContain("WARNA dicatat");
    expect(block).not.toContain("ingat SAYA");
  });

  it("sends the whole Fungu history when opencode lost its context", async () => {
    const history = [
      storedMessage("opencode-acp", "user", "ingat SAYA", 10),
      storedMessage("opencode-acp", "assistant", "SAYA dicatat", 11),
      storedMessage("build", "user", "ingat WARNA", 20),
    ];
    const block = await buildOpencodeCatchUp(memoryStore(history).store, sessionId, true);
    expect(block).toContain("ingat SAYA");
    expect(block).toContain("ingat WARNA");
  });

  it("reports opencode turns the ZCode runtime has not seen (after process start)", async () => {
    const history = [
      storedMessage("build", "user", "lama", 10),
      storedMessage("opencode-acp", "assistant", "jawaban lama", 11),
      storedMessage("build", "user", "baru", 50),
      storedMessage("opencode-acp", "assistant", "jawaban baru", 51),
    ];
    const block = await buildOpencodeRuntimeCatchUp(memoryStore(history).store, sessionId, 40);
    expect(block).toContain("jawaban baru");
    expect(block).not.toContain("jawaban lama");
  });

  it("prepends the catch-up block to the prompt but stores the original user text", async () => {
    const memory = memoryStore([
      storedMessage("claude-cli", "user", "ingat WARNA", 10),
      storedMessage("claude-cli", "assistant", "WARNA dicatat", 11),
    ]);
    const prompts: RpcMessage[] = [];
    const peer = standardPeer({
      "session/prompt": (p, m) => {
        prompts.push(m);
        p.reply(m, promptResult());
      },
    });
    const { controller, events } = createController(peer, memory.store);
    const receipt = await controller.admit("apa warna tadi?", selection, undefined, {
      traceContext,
    });
    if (receipt.kind === "started") await receipt.completion;

    const sent = promptTextOf(prompts[0]!);
    expect(sent).toContain("<conversation_catch_up>");
    expect(sent).toContain("WARNA dicatat");
    expect(sent.endsWith("apa warna tadi?")).toBe(true);
    // Transkrip menyimpan teks asli (tanpa blok) dan pratinjau giliran juga asli.
    await until(
      () => memory.savedParts.some((part) => part.type === "text"),
      "stored user text",
    );
    const userText = memory.savedParts.find((part) => part.type === "text") as
      | { text: string }
      | undefined;
    expect(userText?.text).toBe("apa warna tadi?");
    expect(payload(ofType(events, SessionEventType.TurnStarted)[0]!).input).toBe(
      "apa warna tadi?",
    );
    await controller.close();
  });

  it("resumes with an id, and the prompt after a failed load sends all history", async () => {
    const memory = memoryStore([
      storedMessage("opencode-acp", "user", "fakta BLUEBERRY-42", 10),
      storedMessage("opencode-acp", "assistant", "dicatat", 11),
    ]);
    // Seed the stored engine id that no longer exists on opencode's side.
    memory.entries.push({
      id: "fungu:opencode-session-id:ses_oc_1",
      sessionID: sessionId,
      type: "fungu:opencode-session-id",
      data: { opencodeSessionId: "ses_gone" },
    });
    const prompts: RpcMessage[] = [];
    const peer = standardPeer({
      "session/load": (p, m) => p.fail(m, -32602, "session not found"),
      "session/prompt": (p, m) => {
        prompts.push(m);
        p.reply(m, promptResult());
      },
    });
    const { controller } = createController(peer, memory.store);
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;

    expect(peer.methods()).toContain("session/load");
    expect(peer.methods()).toContain("session/new");
    // Giliran yang memicu fallback belum membawa catch-up (konteks hilang baru diketahui di boot).
    expect(promptTextOf(prompts[0]!)).toBe("satu");
    await until(
      () => memory.entries.some((entry) => entry.data.opencodeSessionId === "ses_fake1"),
      "new id",
    );

    // Spec §7: prompt berikutnya membawa seluruh riwayat Fungu karena opencode kehilangan konteks.
    const second = await controller.admit("lanjut", selection, undefined, { traceContext });
    if (second.kind === "started") await second.completion;
    const sent = promptTextOf(prompts[1]!);
    expect(sent).toContain("<conversation_catch_up>");
    expect(sent).toContain("fakta BLUEBERRY-42");
    expect(sent.endsWith("lanjut")).toBe(true);
    await controller.close();
  });
});

describe("opencode runtime: idle reap (fase D1)", () => {
  // Batas idle diperkecil lewat seam controller saja; produksi tetap 10 menit.
  const IDLE_MS = 40;
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  function idleController(peer: FakePeer, sessionStore?: SessionStorePort) {
    return createOpencodeController(
      {
        sessionId,
        workingDirectory: process.cwd(),
        traceContext,
        appendEvent: async () => undefined,
        readProjection: async () => ({}) as never,
        logger,
        ...(sessionStore ? { sessionStore } : {}),
      },
      { start: peer.start, idleProcessTimeoutMs: IDLE_MS },
    );
  }

  it("closes the idle process after a turn and resumes with session/load on the next prompt", async () => {
    const memory = memoryStore();
    const peer = standardPeer({ "session/prompt": answering(["ok"]) });
    const controller = idleController(peer, memory.store);
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;
    await until(
      () => memory.entries.some((entry) => entry.type === "fungu:opencode-session-id"),
      "stored opencode session id",
    );

    await pause(IDLE_MS * 3);
    expect(peer.killed).toBeGreaterThanOrEqual(1);

    const second = await controller.admit("dua", selection, undefined, { traceContext });
    if (second.kind === "started") await second.completion;
    expect(peer.spawns).toHaveLength(2);
    expect(peer.methods().filter((m) => m === "session/new")).toHaveLength(1);
    const load = peer.received.filter((m) => m.method === "session/load");
    expect(load).toHaveLength(1);
    expect(load[0]!.params).toMatchObject({ sessionId: "ses_fake1", cwd: process.cwd() });
    await controller.close();
  });

  it("never closes a process while a turn is still running, even past the idle limit", async () => {
    const prompts: RpcMessage[] = [];
    const peer = standardPeer({
      "session/prompt": (_p, m) => {
        prompts.push(m);
      },
    });
    const controller = idleController(peer);
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    expect(first.kind).toBe("started");
    await until(() => prompts.length === 1, "running prompt");

    await pause(IDLE_MS * 3);
    expect(peer.killed).toBe(0);

    peer.reply(prompts[0]!, promptResult());
    if (first.kind === "started") await first.completion;
    await pause(IDLE_MS * 3);
    expect(peer.killed).toBeGreaterThanOrEqual(1);
    await controller.close();
  });

  it("close() cancels a pending idle reap so nothing is closed afterwards", async () => {
    const peer = standardPeer({ "session/prompt": answering(["ok"]) });
    const controller = idleController(peer);
    const turn = await controller.admit("satu", selection, undefined, { traceContext });
    if (turn.kind === "started") await turn.completion;

    await controller.close();
    const killedAtClose = peer.killed;
    await pause(IDLE_MS * 3);
    expect(peer.killed).toBe(killedAtClose);
  });
});

describe("CONFIG_OPTIONS fixture", () => {
  it("offers a paid model so selecting any reported model is really exercised", () => {
    const model = CONFIG_OPTIONS.find((o) => o.id === "model")!;
    expect(model.options.some((o) => o.value === PAID_MODEL)).toBe(true);
  });
});

describe("opencode runtime: judul dari session_info_update (fase D2)", () => {
  const infoTitle = (title: string) => ({ sessionUpdate: "session_info_update", title });

  function titleController(peer: FakePeer, persist?: (title: string) => Promise<void>) {
    return createOpencodeController(
      {
        sessionId,
        workingDirectory: process.cwd(),
        traceContext,
        appendEvent: async () => undefined,
        readProjection: async () => ({}) as never,
        logger,
        ...(persist ? { persistGeneratedTitle: persist } : {}),
      },
      { start: peer.start },
    );
  }

  it("forwards the first opencode title once per Fungu session", async () => {
    const persisted: string[] = [];
    const peer = standardPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, infoTitle("Rencana fitur makan online"));
        p.update(sid, infoTitle("Judul kedua"));
        p.update(sid, text(sid, "ok"));
        p.reply(m, promptResult());
      },
    });
    const controller = titleController(peer, async (title) => {
      persisted.push(title);
    });
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;
    await controller.close();
    expect(persisted).toEqual(["Rencana fitur makan online"]);
  });

  it("skips opencode's placeholder title for a new session", async () => {
    const persisted: string[] = [];
    const peer = standardPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, infoTitle("New session - 2026-12-09T04:00:00.000Z"));
        p.update(sid, infoTitle("Login Google di aplikasi mobile"));
        p.update(sid, text(sid, "ok"));
        p.reply(m, promptResult());
      },
    });
    const controller = titleController(peer, async (title) => {
      persisted.push(title);
    });
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;
    await controller.close();
    expect(persisted).toEqual(["Login Google di aplikasi mobile"]);
  });

  it("still forwards a title that arrives after the prompt has already finished", async () => {
    const persisted: string[] = [];    const peer = standardPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.reply(m, promptResult());
        p.update(sid, infoTitle("Judul setelah giliran"));
      },
    });
    const controller = titleController(peer, async (title) => {
      persisted.push(title);
    });
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;
    await until(() => persisted.length === 1, "title after turn");
    await controller.close();
    expect(persisted).toEqual(["Judul setelah giliran"]);
  });

  it("ignores empty titles and never forwards without persistGeneratedTitle", async () => {
    const persisted: string[] = [];
    const peer = standardPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, infoTitle("   "));
        p.update(sid, { sessionUpdate: "session_info_update", title: null });
        p.update(sid, text(sid, "ok"));
        p.reply(m, promptResult());
      },
    });
    const withoutDeps = titleController(peer);
    const first = await withoutDeps.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;
    await withoutDeps.close();
    expect(first.kind).toBe("started");

    const withDeps = titleController(peer, async (title) => {
      persisted.push(title);
    });
    const second = await withDeps.admit("dua", selection, undefined, { traceContext });
    if (second.kind === "started") await second.completion;
    await withDeps.close();
    expect(persisted).toEqual([]);
  });

  it("drops the title replayed by session/load", async () => {
    const titles: string[] = [];
    const peer = standardPeer({
      "session/load": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, infoTitle("Judul lama dari replay"));
        replayHistory(p, sid);
        p.reply(m, { configOptions: CONFIG_OPTIONS });
      },
      "session/prompt": answering(["baru"]),
    });
    const session = new OpencodeAcpSession({
      sessionId,
      workingDirectory: process.cwd(),
      resumeSessionId: "ses_old",
      start: peer.start,
      traceContext,
      appendEvent: async () => undefined,
      readProjection: async () => ({}) as never,
      logger,
      onSessionTitle: (title) => titles.push(title),
    });
    const receipt = session.admitPrompt("lagi", { traceContext, model: FREE_MODEL });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).toContain("session/load");
    expect(titles).toEqual([]);
    await session.close();
  });
});
