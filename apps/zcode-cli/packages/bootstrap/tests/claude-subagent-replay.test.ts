// Fungu: tes replay stream Claude asli (docs/fungu/subagent-panel-claude.md, task H6).
// Fixture merekam satu giliran dengan subagent `Agent` (id, path, dan signature sudah disamarkan),
// lalu diumpankan ke sesi seperti proses CLI sungguhan. Tes ini memastikan pemetaan ke sesi anak
// dan ringkasan kartu tetap benar untuk bentuk stream yang belum pernah disederhanakan.
import { EventEmitter } from "node:events";
import { readFile } from "node:fs/promises";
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
import type { ExternalChildSessionInput } from "../src/external-engine/index.js";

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
  pid = 4343;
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

const traceContext = { traceId: "trc_subagent_replay" } as TraceContext;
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

const FIXTURE_URL = new URL("./fixtures/claude-subagent-stream.jsonl", import.meta.url);

/** Baca fixture sebagai baris JSONL mentah (tanpa mengubah isinya). */
async function readFixtureLines(): Promise<string[]> {
  const content = await readFile(FIXTURE_URL, "utf8");
  return content.split(/\r?\n/u).filter((line) => line.trim() !== "");
}

function createSession() {
  const events: SessionEvent[] = [];
  const childEvents: SessionEvent[] = [];
  const opens: ExternalChildSessionInput[] = [];
  const session = new ClaudeChatSession({
    sessionId: "ses_replay" as SessionId,
    workingDirectory: ".",
    model: "haiku",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
    // Host palsu: record sesi anak dibuat seketika, event anak ditampung untuk diperiksa.
    openChildSession: async (input) => {
      opens.push(input);
      return {
        sessionId: input.childSessionId,
        appendEvent: async (event) => {
          childEvents.push(event);
        },
      };
    },
  });
  const child = spawned[spawned.length - 1];
  return { session, events, childEvents, opens, child };
}

const payloadOf = (event: SessionEvent): Record<string, unknown> =>
  event.payload as Record<string, unknown>;

describe("replay stream subagent Claude asli (H6)", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("fixture asli → satu SubagentSpawned, transkrip anak lengkap, ringkasan kartu bersih", async () => {
    const fixture = await readFixtureLines();
    expect(fixture).toHaveLength(113);

    const { session, events, childEvents, opens, child } = createSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();

    // Umpankan setiap baris seperti proses CLI menulis ke stdout.
    for (const line of fixture) {
      child.stdout.emit("data", `${line}\n`);
    }
    await settle();

    // Tepat satu subagent dengan sesi anak, dan id-nya memakai aturan `subagent_<id tool>`.
    const spawnedEvents = events.filter(
      (event) => event.type === SessionEventType.SubagentSpawned,
    );
    expect(spawnedEvents).toHaveLength(1);
    const spawnedPayload = payloadOf(spawnedEvents[0]!);
    expect(spawnedPayload).toMatchObject({
      parentToolCallId: "tool_toolu_01KXtgSdyJ4RQpSB8koHNtMb",
      agentType: "general-purpose",
    });
    expect(spawnedPayload.childSessionId).toBe(
      "sess_subagent_tool_toolu_01KXtgSdyJ4RQpSB8koHNtMb",
    );
    expect(opens).toHaveLength(1);
    expect(opens[0]!.childSessionId).toBe(spawnedPayload.childSessionId);

    // Semua event anak memakai sessionId anak.
    expect(childEvents.length).toBeGreaterThan(0);
    expect(
      childEvents.every((event) => event.sessionId === spawnedPayload.childSessionId),
    ).toBe(true);

    // TurnStarted lalu tiga tool anak, berurutan sesuai fixture.
    const childTypes = childEvents.map((event) => event.type);
    expect(childTypes[0]).toBe(SessionEventType.TurnStarted);
    const scheduled = childEvents
      .filter((event) => event.type === SessionEventType.ToolCallScheduled)
      .map((event) => String(payloadOf(event).toolName));
    expect(scheduled).toEqual(["Glob", "Bash", "Read"]);

    // Laporan `SubagentHandback` tampil sebagai teks jawaban, bukan baris tool.
    expect(scheduled).not.toContain("SubagentHandback");
    const streamingText = childEvents
      .filter((event) => event.type === SessionEventType.ModelStreaming)
      .map((event) => String(payloadOf(event).delta ?? ""))
      .join("");
    expect(streamingText).toContain("Fungu adalah fork ZCode.");

    // Giliran anak ditutup dengan TurnComplete success yang membawa laporan.
    const childComplete = childEvents.at(-1);
    expect(childComplete?.type).toBe(SessionEventType.TurnComplete);
    expect(payloadOf(childComplete!).resultType).toBe("success");
    expect(String(payloadOf(childComplete!).response)).toContain("Fungu adalah fork ZCode.");
    expect(childTypes).not.toContain(SessionEventType.TurnError);

    // Ringkasan kartu memakai laporan, tanpa penunjuk harness maupun bingkai hand-back.
    const stopped = events.find((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toBeDefined();
    const stoppedPayload = payloadOf(stopped!);
    expect(stoppedPayload).toMatchObject({
      status: "success",
      childSessionId: spawnedPayload.childSessionId,
    });
    const result = String(stoppedPayload.result);
    expect(result).toContain("Fungu adalah fork ZCode.");
    expect(result).not.toContain("This agent's report");
    expect(result).not.toContain("[Subagent hand-back]");
  });
});
