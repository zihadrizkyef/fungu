// Fungu: replay fixture stream Claude asli (Bash dan subagent `run_in_background`) lewat ClaudeChatSession
// dan kunci event BackgroundTaskStarted/Completed yang menyalakan kilau kartu kanvas
// (docs/fungu/claude-subscription.md, "Pekerjaan background menahan penutupan").
import { EventEmitter } from "node:events";
import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly stdin = { write: () => true, end: () => undefined, on: () => undefined };
  pid = 4646;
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

const traceContext = { traceId: "trc_background_events" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

async function fixtureLines(name: string): Promise<string[]> {
  const content = await readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
  return content.split(/\r?\n/u).filter((line) => line.trim() !== "");
}

const isResult = (line: string): boolean => JSON.parse(line).type === "result";
const isBackgroundChange = (line: string): boolean => {
  const raw = JSON.parse(line) as { type?: string; subtype?: string };
  return raw.type === "system" && raw.subtype === "background_tasks_changed";
};

function createSession() {
  const events: SessionEvent[] = [];
  const session = new ClaudeChatSession({
    sessionId: "ses_background" as SessionId,
    workingDirectory: ".",
    model: "haiku",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
  });
  return { session, events, child: spawned[spawned.length - 1]! };
}

async function feed(child: FakeChild, lines: string[]): Promise<void> {
  for (const line of lines) child.stdout.emit("data", `${line}\n`);
  await settle();
}

const payloadOf = (event: SessionEvent): Record<string, unknown> =>
  event.payload as Record<string, unknown>;
const typesOf = (events: SessionEvent[], type: SessionEventType): SessionEvent[] =>
  events.filter((event) => event.type === type);

describe("event task background Claude (fixture nyata)", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it.each([
    {
      fixture: "claude-background-bash-stream.jsonl",
      taskId: "b4t85t9vt",
      taskKind: "bash",
      toolName: "Bash",
    },
    {
      fixture: "claude-background-agent-stream.jsonl",
      taskId: "af3d06398c8033819",
      taskKind: "subagent",
      toolName: "Agent",
    },
  ])(
    "$fixture: Started saat giliran, Completed(completed) setelah result",
    async ({ fixture, taskId, taskKind, toolName }) => {
      const lines = await fixtureLines(fixture);
      const { session, events, child } = createSession();
      session.admitPrompt("jalankan di latar", { traceContext });
      await settle();
      await feed(child, lines);

      const started = typesOf(events, SessionEventType.BackgroundTaskStarted);
      const completed = typesOf(events, SessionEventType.BackgroundTaskCompleted);
      expect(started).toHaveLength(1);
      expect(completed).toHaveLength(1);
      expect(payloadOf(started[0]!)).toMatchObject({
        taskId,
        taskKind,
        toolName,
        status: "running",
        cancellable: false,
      });
      expect(String(payloadOf(started[0]!).description)).not.toBe("");
      expect(payloadOf(completed[0]!)).toMatchObject({
        taskId,
        taskKind,
        status: "completed",
        cancellable: false,
      });
      // Tidak ada childSessionId: tidak menggandakan baris subagent dan tidak ikut hitungan "受阻 child".
      expect(payloadOf(started[0]!).childSessionId).toBeUndefined();

      // Urutan: Started sebelum TurnComplete giliran pertama, Completed sesudahnya (tiba setelah `result`).
      const indexOf = (event: SessionEvent) => events.indexOf(event);
      const firstTurnComplete = events.findIndex(
        (event) => event.type === SessionEventType.TurnComplete,
      );
      expect(firstTurnComplete).toBeGreaterThan(-1);
      expect(indexOf(started[0]!)).toBeLessThan(firstTurnComplete);
      expect(indexOf(completed[0]!)).toBeGreaterThan(firstTurnComplete);
      expect(indexOf(started[0]!)).toBeLessThan(indexOf(completed[0]!));
    },
  );

  it("proses keluar saat task berjalan: Completed(cancelled) untuk task yang tersisa", async () => {
    const lines = await fixtureLines("claude-background-bash-stream.jsonl");
    const startIndex = lines.findIndex(isBackgroundChange);
    const resultIndex = lines.findIndex(isResult);
    expect(startIndex).toBeGreaterThan(-1);
    expect(resultIndex).toBeGreaterThan(startIndex);

    const { session, events, child } = createSession();
    session.admitPrompt("jalankan di latar", { traceContext });
    await settle();
    // Sampai `result` giliran pertama saja: task masih berjalan, lalu proses mati.
    await feed(child, lines.slice(0, resultIndex + 1));
    expect(typesOf(events, SessionEventType.BackgroundTaskStarted)).toHaveLength(1);
    expect(typesOf(events, SessionEventType.BackgroundTaskCompleted)).toHaveLength(0);

    child.emit("close", null, "SIGTERM");
    await settle();

    const completed = typesOf(events, SessionEventType.BackgroundTaskCompleted);
    expect(completed).toHaveLength(1);
    expect(payloadOf(completed[0]!)).toMatchObject({
      taskId: "b4t85t9vt",
      taskKind: "bash",
      status: "cancelled",
      cancellable: false,
    });
    // Event masuk lewat antrean yang sama, di belakang TurnComplete giliran terakhir.
    expect(events.indexOf(completed[0]!)).toBeGreaterThan(
      events.findIndex((event) => event.type === SessionEventType.TurnComplete),
    );
  });

  it("proses keluar tanpa task background tidak memancarkan event task", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("halo", { traceContext });
    await settle();
    child.emit("close", 0, null);
    await settle();
    expect(typesOf(events, SessionEventType.BackgroundTaskStarted)).toHaveLength(0);
    expect(typesOf(events, SessionEventType.BackgroundTaskCompleted)).toHaveLength(0);
  });
});
