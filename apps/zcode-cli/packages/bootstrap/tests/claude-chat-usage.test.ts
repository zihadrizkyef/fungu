// Fungu: pemakaian token Claude mengisi indikator konteks composer
// (docs/fungu/indikator-konteks-claude.md). CLI `claude` dimock; baris stream-json disuntik
// lewat stdout, seperti test kuota.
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
  spawn: vi.fn(() => {
    const child = new FakeChild();
    (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    spawned.push(child);
    return child as unknown as ChildProcess;
  }),
}));

const traceContext = { traceId: "trc_usage" } as TraceContext;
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

const createSession = () => {
  const events: SessionEvent[] = [];
  const session = new ClaudeChatSession({
    sessionId: "ses_usage" as SessionId,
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
};

/** Bentuk nyata `result`: usage mentah + modelUsage membawa contextWindow per model. */
const resultLine = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "oke",
  session_id: "claude_1",
  usage: {
    input_tokens: 2,
    output_tokens: 6,
    cache_read_input_tokens: 84_861,
    cache_creation_input_tokens: 22_718,
  },
  modelUsage: {
    "claude-haiku-5-5": {
      inputTokens: 2,
      outputTokens: 6,
      cacheReadInputTokens: 84_861,
      cacheCreationInputTokens: 22_718,
      contextWindow: 1_000_000,
    },
  },
};

const modelCompletePayload = (events: SessionEvent[]) => {
  const event = events.find((candidate) => candidate.type === SessionEventType.ModelComplete);
  return event?.payload as
    | {
        contextWindow?: number;
        usage: {
          inputTokens: number;
          outputTokens: number;
          totalTokens: number;
          cacheReadTokens: number;
          cacheWriteTokens: number;
        };
      }
    | undefined;
};

describe("claude token usage → context indicator", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("carries the CLI context window and folds cache tokens into the input window", async () => {
    const { session, events, child } = createSession();
    const admission = session.admitPrompt("halo", { traceContext });
    await settle();

    feed(child, [resultLine]);
    await admission.completion;
    await settle();

    const payload = modelCompletePayload(events);
    expect(payload?.contextWindow).toBe(1_000_000);
    // input_tokens dari CLI tidak memuat cache; meter konteks butuh seluruh jendela input.
    expect(payload?.usage.inputTokens).toBe(2 + 84_861 + 22_718);
    expect(payload?.usage.totalTokens).toBe(2 + 84_861 + 22_718 + 6);
    expect(payload?.usage.cacheReadTokens).toBe(84_861);
    expect(payload?.usage.cacheWriteTokens).toBe(22_718);
  });

  it("uses the model that consumed the most input when subagents add a second model", async () => {
    const { session, events, child } = createSession();
    const admission = session.admitPrompt("halo", { traceContext });
    await settle();

    feed(child, [
      {
        ...resultLine,
        modelUsage: {
          "claude-haiku-5-5": {
            inputTokens: 10,
            outputTokens: 5,
            contextWindow: 200_000,
          },
          "claude-sonnet-4-5": {
            inputTokens: 50_000,
            outputTokens: 900,
            contextWindow: 1_000_000,
          },
        },
      },
    ]);
    await admission.completion;
    await settle();

    expect(modelCompletePayload(events)?.contextWindow).toBe(1_000_000);
  });

  it("omits contextWindow when the CLI result does not report modelUsage", async () => {
    const { session, events, child } = createSession();
    const admission = session.admitPrompt("halo", { traceContext });
    await settle();

    feed(child, [
      {
        type: "result",
        subtype: "success",
        is_error: false,
        result: "oke",
        session_id: "claude_1",
        usage: { input_tokens: 1, output_tokens: 2 },
      },
    ]);
    await admission.completion;
    await settle();

    expect(modelCompletePayload(events)?.contextWindow).toBeUndefined();
  });
});
