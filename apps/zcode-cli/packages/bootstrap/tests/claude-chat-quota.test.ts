// Fungu: jalur kuota langganan Claude (docs/fungu/claude-quota-continue.md).
// CLI `claude` dimock sebagai ChildProcess tiruan; baris stream-json disuntik lewat stdout.
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SessionEventType,
  type SessionEvent,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
  type TurnInputIntentMetadata,
} from "@zcode/contracts";
import type { Logger } from "@zcode/contracts";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";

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

const traceContext = { traceId: "trc_quota" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

const feed = (child: FakeChild, lines: object[]): void => {
  child.stdout.emit("data", `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
};

/** Bentuk nyata CLI: jendela 5 jam/mingguan di `rate_limit_info.unifiedWindows`. */
const quotaWindowEventLine = (resetsAtMs: number) => ({
  type: "rate_limit_event",
  rate_limit_info: {
    status: "rejected",
    // CLI mengirim epoch detik.
    unifiedWindows: {
      five_hour: { utilization: 0.99, resetsAt: Math.floor(resetsAtMs / 1000) },
      seven_day: { utilization: 0.25, resetsAt: Math.floor(resetsAtMs / 1000) + 86_400 },
    },
  },
  session_id: "claude_1",
});

/** Versi CLI yang mengirim reset di akar `rate_limit_info` (jalur cadangan). */
const flatQuotaEventLine = (resetsAtMs: number) => ({
  type: "rate_limit_event",
  rate_limit_info: {
    status: "rejected",
    resetsAt: Math.floor(resetsAtMs / 1000),
    rateLimitType: "five_hour",
  },
  session_id: "claude_1",
});

const quotaResultLine = {
  type: "result",
  subtype: "error_during_execution",
  is_error: true,
  result: "Claude AI usage limit reached",
  session_id: "claude_1",
};

const successResultLine = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "oke",
  session_id: "claude_1",
  usage: { input_tokens: 1, output_tokens: 2 },
};

function createSession(sessionStore?: SessionStorePort) {
  const events: SessionEvent[] = [];
  const session = new ClaudeChatSession({
    sessionId: "ses_quota" as SessionId,
    workingDirectory: ".",
    model: "haiku",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
    ...(sessionStore ? { sessionStore } : {}),
  });
  const child = spawned[spawned.length - 1];
  return { session, events, child };
}

const turnErrors = (events: SessionEvent[]) =>
  events
    .filter((event) => event.type === SessionEventType.TurnError)
    .map(
      (event) =>
        event.payload as {
          error: { code: string; message: string; retryable: boolean };
        },
    );

const stdinUserLines = (child: FakeChild): string[] =>
  child.stdin.lines.filter((line) => line.startsWith('{"type":"user"'));

describe("claude quota limit", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("classifies the limit from rate_limit_event and carries the reset time", async () => {
    const { session, events, child } = createSession();
    // CLI mengirim epoch detik; bandingkan dengan ISO yang kehilangan fraksi milidetik.
    const resetAtSeconds = Math.floor((Date.now() + 3 * 60 * 60_000) / 1000);
    const resetAt = resetAtSeconds * 1000;
    const admission = session.admitPrompt("lanjutkan pekerjaan", { traceContext });
    await settle();

    feed(child, [quotaWindowEventLine(resetAt), quotaResultLine]);
    await admission.completion.catch(() => undefined);
    await settle();

    const errors = turnErrors(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.error.code).toBe("fungu.claude.quotaExhausted");
    expect(errors[0]?.error.retryable).toBe(false);
    expect(errors[0]?.error.message).toContain("5-hour limit");
    expect(errors[0]?.error.message).toContain(new Date(resetAt).toISOString());
  });

  it("falls back to the epoch in the error text when no quota event arrives", async () => {
    const { session, events, child } = createSession();
    const resetAt = Math.floor((Date.now() + 90 * 60_000) / 1000);
    const admission = session.admitPrompt("lanjutkan pekerjaan", { traceContext });
    await settle();

    feed(child, [
      { ...quotaResultLine, result: `Claude AI usage limit reached|${resetAt}` },
    ]);
    await admission.completion.catch(() => undefined);
    await settle();

    const errors = turnErrors(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.error.code).toBe("fungu.claude.quotaExhausted");
    expect(errors[0]?.error.message).toContain(new Date(resetAt * 1000).toISOString());
  });

  it("keeps the process alive so the continue prompt starts a new turn", async () => {
    const { session, events, child } = createSession();
    const first = session.admitPrompt("lanjutkan pekerjaan", { traceContext });
    await settle();
    feed(child, [quotaWindowEventLine(Date.now() + 60 * 60_000), quotaResultLine]);
    await first.completion.catch(() => undefined);
    await settle();
    expect(session.alive).toBe(true);

    // Jembatan "lanjut otomatis": pesan continue baru memakai proses yang sama.
    const second = session.admitPrompt("Continue from where you left off.", { traceContext });
    await settle();
    expect(stdinUserLines(child)).toHaveLength(2);

    feed(child, [successResultLine]);
    await second.completion;
    await settle();

    const started = events.filter((event) => event.type === SessionEventType.TurnStarted);
    expect(started).toHaveLength(2);
    expect(events.some((event) => event.type === SessionEventType.TurnComplete)).toBe(true);
  });

  // Aturan 11: Claude CLI dulu membuang intent, sehingga penanda lanjut kuota akan jadi bubble.
  it("carries the quotaResume source to TurnStarted and the stored message, typed input unchanged", async () => {
    const saved: Array<{ role: string; metadata?: Record<string, unknown> }> = [];
    const store = {
      saveMessage: async (message: (typeof saved)[number]) => void saved.push(message),
      savePart: async () => undefined,
    } as unknown as SessionStorePort;
    const { session, events, child } = createSession(store);
    const intentOf = (id: string): TurnInputIntentMetadata => ({
      sourceCommandId: id,
      queueItemId: id,
      clientId: "client",
      kind: "sendText",
      admissionSeq: 1,
      admittedAt: 1,
      requestedDelivery: "startNow",
      admittedDelivery: "startNow",
    });
    const typed = session.admitPrompt("ketikan user", { traceContext, intent: intentOf("typed") });
    await settle();
    feed(child, [successResultLine]);
    await typed.completion;
    const resumed = session.admitPrompt("lanjut", {
      traceContext,
      intent: { ...intentOf("resume"), source: { kind: "quotaResume" } },
    });
    await settle();
    feed(child, [successResultLine]);
    await resumed.completion;
    await settle();

    const intents = events
      .filter((event) => event.type === SessionEventType.TurnStarted)
      .map((event) => (event.payload as { intent?: TurnInputIntentMetadata }).intent);
    expect(intents).toEqual([
      undefined,
      expect.objectContaining({ sourceCommandId: "resume", source: { kind: "quotaResume" } }),
    ]);
    const users = saved.filter((message) => message.role === "user");
    expect(users.map((message) => message.metadata)).toEqual([
      undefined,
      { inputIntent: intents[1] },
    ]);
  });

  it("reads the flat rate_limit_info reset shape as a fallback", async () => {
    const { session, events, child } = createSession();
    const resetAtSeconds = Math.floor((Date.now() + 2 * 60 * 60_000) / 1000);
    const admission = session.admitPrompt("lanjutkan pekerjaan", { traceContext });
    await settle();

    feed(child, [flatQuotaEventLine(resetAtSeconds * 1000), quotaResultLine]);
    await admission.completion.catch(() => undefined);
    await settle();

    const errors = turnErrors(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.error.code).toBe("fungu.claude.quotaExhausted");
    expect(errors[0]?.error.message).toContain(new Date(resetAtSeconds * 1000).toISOString());
  });
});
