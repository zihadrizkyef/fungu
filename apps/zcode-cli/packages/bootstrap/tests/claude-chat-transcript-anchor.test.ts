// Fungu: regresi "prompt pertama tampil dua kali" (docs/fungu/claude-subscription.md, Batasan).
// Baris transkrip mesin luar harus membawa anchor.turnId supaya cold merge di tengah giliran
// tidak mensintesis TurnStarted kedua untuk pesan user giliran yang masih berjalan.
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SessionEventType,
  type Logger,
  type MessageWithParts,
  type SessionEvent,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";
import { createClaudeChatController } from "../src/claude-cli-runtime/controller.js";
import type { ClaudeModelSelection } from "../src/claude-cli-runtime/contract.js";
import { mergeColdConversationEvents } from "../src/zcode-protocol-v4/cold-event-merge.js";

class FakeStdin {
  readonly lines: string[] = [];
  write(chunk: string): void {
    this.lines.push(chunk);
  }
  end(): void {}
  on(): void {}
}

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly stdin = new FakeStdin();
  pid = 4243;
  exitCode = null as number | null;
  killed = false;
  kill(): boolean {
    this.killed = true;
    return true;
  }
}

const spawned: FakeChild[] = [];

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn(() => {
    const child = new FakeChild();
    (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    spawned.push(child);
    return child as unknown as ChildProcess;
  }),
}));

// Probe konektor MCP men-spawn proses `claude` pendek dan menunggu jawabannya; di sini tidak relevan.
vi.mock("../src/claude-cli-runtime/claudeMcpConnectors.js", () => ({
  unauthenticatedClaudeAiConnectors: async () => [],
}));

const SESSION_ID = "ses_anchor" as SessionId;
const traceContext = { traceId: "trc_anchor" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;
const selection: ClaudeModelSelection = { providerId: "claude-cli", modelId: "haiku" };
const resultLine = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "oke",
  session_id: "claude_anchor",
  total_cost_usd: 0,
  usage: { input_tokens: 1, output_tokens: 2 },
};

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i += 1) await new Promise((resolve) => setTimeout(resolve, 4));
};

const feed = (child: FakeChild, lines: object[]): void => {
  child.stdout.emit("data", `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
};

/** Session store tiruan yang merekam message/part. */
function createRecordingStore() {
  const messages = new Map<string, MessageWithParts>();
  // Hanya metode yang dipakai jalur ini; sisanya sengaja tidak ada (pemanggil memeriksa opsional).
  const store = {
    saveMessage: async (message: MessageWithParts["info"]) => {
      const existing = messages.get(String(message.id));
      messages.set(String(message.id), { info: message, parts: existing?.parts ?? [] });
    },
    savePart: async (part: MessageWithParts["parts"][number]) => {
      const owner = messages.get(String(part.messageID));
      if (owner) owner.parts.push(part);
    },
    messages: async () => [...messages.values()],
  } as unknown as SessionStorePort;
  return { store, messages };
}

const turnStartedEvents = (events: readonly SessionEvent[]) =>
  events.filter((event) => event.type === SessionEventType.TurnStarted);

describe("claude transcript anchor", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("anchors the user row to its turn so a mid-turn cold merge keeps one user input", async () => {
    const { store, messages } = createRecordingStore();
    const events: SessionEvent[] = [];
    const session = new ClaudeChatSession({
      sessionId: SESSION_ID,
      workingDirectory: ".",
      model: "haiku",
      traceContext,
      sessionStore: store,
      appendEvent: async (event) => {
        events.push(event);
      },
      readProjection: async () => ({}) as never,
      logger,
    });
    const receipt = session.admitPrompt("Balas satu kata saja: OK", {
      traceContext,
      inputId: "cmd_first",
      model: "haiku",
    });
    expect(receipt.kind).toBe("started");
    await settle();

    const [started] = turnStartedEvents(events);
    const userRow = [...messages.values()].find((message) => message.info.role === "user");
    expect(userRow?.info.anchor).toEqual({
      turnId: started.turnId,
      origin: "realUser",
      sourceCommandId: "cmd_first",
    });

    // Giliran masih berjalan (belum ada TurnComplete): UI berlangganan di titik ini.
    const merged = mergeColdConversationEvents({
      sessionId: SESSION_ID,
      memoryEvents: events,
      messages: [...messages.values()],
    });
    expect(turnStartedEvents(merged.events)).toHaveLength(1);

    feed(spawned[0], [
      { type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: "OK" } } },
      resultLine,
    ]);
    await settle();
    const assistantRow = [...messages.values()].find(
      (message) => message.info.role === "assistant",
    );
    expect(assistantRow?.info.anchor).toEqual({ turnId: started.turnId });
  });

  it("pre-assigns the drained turn id so the queued row anchors to the turn it starts", async () => {
    const { store, messages } = createRecordingStore();
    const events: SessionEvent[] = [];
    const controller = createClaudeChatController({
      sessionId: "ses_anchor_queue" as SessionId,
      workingDirectory: ".",
      traceContext,
      sessionStore: store,
      appendEvent: async (event) => {
        events.push(event);
      },
      readProjection: async () => ({}) as never,
      logger,
    });
    await controller.admit("pertama", selection, undefined, { traceContext });
    await controller.admit("kedua", selection, undefined, {
      traceContext,
      inputId: "cmd_q2",
      intent: {
        sourceCommandId: "cmd_q2",
        queueItemId: "q2",
        clientId: "cli",
        kind: "sendText",
        admissionSeq: 2,
        admittedAt: Date.now(),
        requestedDelivery: "queue",
        admittedDelivery: "queue",
      } as never,
    });
    await settle();
    feed(spawned[0], [resultLine]);
    await settle();

    const drainedTurn = turnStartedEvents(events)[1];
    expect(drainedTurn).toBeDefined();
    const drainedRow = messages.get((drainedTurn.payload as { messageId: string }).messageId);
    expect(drainedRow?.info.anchor?.turnId).toBe(drainedTurn.turnId);
    expect(drainedRow?.info.anchor?.sourceCommandId).toBe("cmd_q2");
  });
});
