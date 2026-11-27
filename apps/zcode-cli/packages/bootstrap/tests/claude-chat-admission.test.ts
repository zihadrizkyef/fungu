// Fungu: antrean & steer saat giliran Claude berjalan (docs/fungu/claude-subscription.md §7).
// CLI `claude` dimock sebagai ChildProcess tiruan; baris stream-json disuntik lewat stdout.
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SessionEventType,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import type { Logger } from "@zcode/contracts";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";
import { createClaudeChatController } from "../src/claude-cli-runtime/controller.js";
import type { ClaudeModelSelection } from "../src/claude-cli-runtime/contract.js";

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
  pid = 4242;
  exitCode = null as number | null;
  killed = false;
  kill(): boolean {
    this.killed = true;
    return true;
  }
}

const spawned: FakeChild[] = [];

vi.mock("node:child_process", () => ({
  spawn: vi.fn((_command: string, _args: string[]) => {
    const child = new FakeChild();
    (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    spawned.push(child);
    return child as unknown as ChildProcess;
  }),
}));

const traceContext = { traceId: "trc_1" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const selection: ClaudeModelSelection = {
  providerId: "claude-cli",
  modelId: "haiku",
};

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

const resultLine = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "oke",
  session_id: "claude_1",
  total_cost_usd: 0,
  usage: { input_tokens: 1, output_tokens: 2 },
};

const userEchoLine = (text: string) => ({
  type: "user",
  message: { role: "user", content: text },
  session_id: "claude_1",
});

const feed = (child: FakeChild, lines: object[]): void => {
  child.stdout.emit("data", `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
};

function createSession() {
  const events: SessionEvent[] = [];
  const session = new ClaudeChatSession({
    sessionId: "ses_1" as SessionId,
    workingDirectory: ".",
    model: "haiku",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
  });
  const child = spawned[spawned.length - 1];
  return { session, events, child };
}

function createController() {
  const events: SessionEvent[] = [];
  const controller = createClaudeChatController({
    sessionId: "ses_1" as SessionId,
    workingDirectory: ".",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
  });
  return { controller, events };
}

const turnIntent = (
  requestedDelivery: "startNow" | "queue" | "guide",
  queueItemId: string,
  extra: Record<string, unknown> = {},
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
    ...extra,
  }) as never;

const stdinUserLines = (child: FakeChild): string[] =>
  child.stdin.lines.filter((line) => line.startsWith('{"type":"user"'));

describe("claude chat admission (queue & steer)", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("holds a follow-up as a queue item while a turn runs, then drains it as a new turn", async () => {
    const { controller, events } = createController();
    const first = await controller.admit("pertama", selection, undefined, { traceContext });
    expect(first.kind).toBe("started");
    const child = spawned[0];

    const held = await controller.admit("kedua", selection, undefined, {
      traceContext,
      intent: turnIntent("queue", "q2"),
    });
    expect(held.kind).toBe("queued");
    expect(held.queueLength).toBe(1);
    await settle();
    expect(events.some((event) => event.type === SessionEventType.TurnSteerQueued)).toBe(true);
    expect(controller.ownsPendingInput("q2")).toBe(true);

    feed(child, [resultLine]);
    await settle();
    feed(child, [resultLine]);
    await settle();

    const drained = events.filter((event) => event.type === SessionEventType.TurnSteerDrained);
    expect(drained).toHaveLength(1);
    const drainedPayload = drained[0].payload as {
      drainedInputs?: Array<{ messageId: string; delivery: string; text: string }>;
    };
    expect(drainedPayload.drainedInputs?.[0]?.delivery).toBe("queue");
    expect(drainedPayload.drainedInputs?.[0]?.text).toBe("kedua");
    const turnStarted = events.filter((event) => event.type === SessionEventType.TurnStarted);
    expect(turnStarted).toHaveLength(2);
    expect((turnStarted[1].payload as { messageId: string }).messageId).toBe(
      drainedPayload.drainedInputs?.[0]?.messageId,
    );
    expect((turnStarted[1].payload as { input: string }).input).toBe("kedua");
    // Kedua prompt sampai ke CLI: satu saat admit, satu saat drain.
    expect(stdinUserLines(child).length).toBe(2);
    expect(controller.ownsPendingInput("q2")).toBe(false);
  });

  it("steers a running turn with a guide delivery without creating a queue item", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const child = spawned[0];

    const steered = await controller.admit("arahkan ke test dulu", selection, undefined, {
      traceContext,
      intent: turnIntent("guide", "q3"),
    });
    expect(steered.kind).toBe("queued");
    await settle();

    const drained = events.filter((event) => event.type === SessionEventType.TurnSteerDrained);
    expect(drained).toHaveLength(1);
    const drainedPayload = drained[0].payload as {
      drainedInputs?: Array<{ delivery: string; text: string }>;
      targetTurnId: string;
    };
    expect(drainedPayload.drainedInputs?.[0]?.delivery).toBe("guide");
    expect(drainedPayload.drainedInputs?.[0]?.text).toBe("arahkan ke test dulu");
    expect(events.some((event) => event.type === SessionEventType.SessionInputPromoted)).toBe(true);
    // Steer ditulis ke stdin segera, tanpa item antrean.
    expect(stdinUserLines(child).length).toBe(2);
    expect(events.some((event) => event.type === SessionEventType.TurnSteerQueued)).toBe(false);
    expect(controller.ownsPendingInput("q3")).toBe(false);
  });

  it("interrupts the running turn for a startNow delivery, then starts a new turn", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const child = spawned[0];

    const pendingStart = controller.admit("kirim sekarang", selection, undefined, {
      traceContext,
      intent: turnIntent("startNow", "q4"),
    });
    await settle();
    expect(child.stdin.lines.some((line) => line.includes('"interrupt"'))).toBe(true);

    feed(child, [resultLine]);
    const started = await pendingStart;
    await settle();
    feed(child, [resultLine]);
    await settle();

    expect(started.kind).toBe("started");
    const turnStarted = events.filter((event) => event.type === SessionEventType.TurnStarted);
    expect(turnStarted).toHaveLength(2);
    expect((turnStarted[1].payload as { input: string }).input).toBe("kirim sekarang");
  });

  it("discards a held queue item so it never drains", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const child = spawned[0];
    await controller.admit("kedua", selection, undefined, {
      traceContext,
      intent: turnIntent("queue", "q2"),
    });
    await controller.admit("ketiga", selection, undefined, {
      traceContext,
      intent: turnIntent("queue", "q3"),
    });

    expect(await controller.discardPendingInput("q2")).toBe(true);
    await settle();
    expect(events.some((event) => event.type === SessionEventType.TurnSteerDiscarded)).toBe(true);

    feed(child, [resultLine]);
    await settle();
    feed(child, [resultLine]);
    await settle();

    const drainedTexts = events
      .filter((event) => event.type === SessionEventType.TurnSteerDrained)
      .map((event) => (event.payload as { drainedInputs?: Array<{ text: string }> }).drainedInputs?.[0]?.text);
    expect(drainedTexts).toEqual(["ketiga"]);
  });

  it("anchors a CLI auto-started turn when the steered echo arrives after the turn ended", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const child = spawned[0];
    const steered = await controller.admit("steer akhir", selection, undefined, {
      traceContext,
      intent: turnIntent("guide", "q5"),
    });
    expect(steered.kind).toBe("queued");
    await settle();
    const promoted = events.find(
      (event) => event.type === SessionEventType.SessionInputPromoted,
    );
    const steeredMessageId = (promoted?.payload as { messageId: string }).messageId;

    feed(child, [resultLine]);
    await settle();
    // CLI memulai giliran baru untuk pesan steer: echo user datang tanpa giliran aktif.
    feed(child, [userEchoLine("steer akhir")]);
    await settle();

    const turnStarted = events.filter((event) => event.type === SessionEventType.TurnStarted);
    expect(turnStarted).toHaveLength(2);
    expect((turnStarted[1].payload as { messageId?: string }).messageId).toBe(steeredMessageId);
    expect((turnStarted[1].payload as { input: string }).input).toBe("steer akhir");

    feed(child, [{ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: "lanjut" } } }, resultLine]);
    await settle();
    const completes = events.filter((event) => event.type === SessionEventType.TurnComplete);
    expect(completes).toHaveLength(2);
  });

  it("resolves a steered echo mid-turn as merged without starting a new turn", async () => {
    const { session } = createSession();
    const child = spawned[0];
    session.admitPrompt("pertama", { traceContext });
    session.steerPrompt("arahkan", { traceContext });
    feed(child, [userEchoLine("arahkan")]);
    feed(child, [resultLine]);
    await settle();

    expect(session.busy).toBe(false);
    expect(session.pendingSteerCount).toBe(0);
  });
});
