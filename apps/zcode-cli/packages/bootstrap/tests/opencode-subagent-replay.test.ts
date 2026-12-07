// Fungu: tes replay fixture ACP opencode asli (docs/fungu/subagent-panel-claude.md, O4).
// Fixture direkam lewat `opencode acp` (v2.4.3) dan dimock oleh peer ACP tiruan; tidak ada proses nyata.
// Urutan penting: `child_update status:created` tiba sebelum penghubung `rawOutput.metadata.sessionID`,
// dan notifikasi anak berikutnya tetap datang setelah `session/prompt` induk selesai.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import type {
  ExternalChildSessionHandle,
  ExternalChildSessionInput,
} from "../src/external-engine/index.js";
import { OpencodeAcpSession } from "../src/opencode-acp-runtime/opencodeSession.js";
import {
  FREE_MODEL,
  standardPeer,
  type FakePeer,
  type RpcMessage,
} from "./opencode-acp-fake-peer.js";

const traceContext = { traceId: "trc_replay" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;
const sessionId = "ses_parent_replay" as SessionId;

interface FixtureLine {
  method: string;
  params: Record<string, unknown>;
}

/** Membaca fixture ACP dan mempertahankan method + params tiap notifikasi. */
async function readFixture(): Promise<FixtureLine[]> {
  const raw = await readFile(
    new URL("./fixtures/opencode-subagent-acp.jsonl", import.meta.url),
    "utf8",
  );
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => {
      const message = JSON.parse(line) as {
        method?: unknown;
        params?: Record<string, unknown>;
      };
      if (typeof message.method !== "string") throw new Error("fixture line without method");
      return { method: message.method, params: message.params ?? {} };
    });
}

/** Indeks notifikasi induk pertama yang membawa `usage_update` (batas akhir prompt). */
function firstUsageUpdateIndex(lines: FixtureLine[]): number {
  const index = lines.findIndex((line) => {
    if (line.method !== "session/update") return false;
    const update = line.params.update as { sessionUpdate?: unknown } | undefined;
    return update?.sessionUpdate === "usage_update";
  });
  if (index < 0) throw new Error("fixture has no parent usage_update");
  return index;
}

const promptResult = () => ({
  stopReason: "end_turn",
  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 20, cachedReadTokens: 5 },
});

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

function createSession(peer: FakePeer, opens: ExternalChildSessionInput[], childEvents: SessionEvent[]) {
  const events: SessionEvent[] = [];
  const session = new OpencodeAcpSession({
    sessionId,
    workingDirectory: process.cwd(),
    resumeSessionId: null,
    start: peer.start,
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
    // openChildSession palsu: handle anak menampung event dan mencatat pembukaannya.
    openChildSession: async (input) => {
      opens.push(input);
      const handle: ExternalChildSessionHandle = {
        sessionId: input.childSessionId,
        appendEvent: async (event) => {
          childEvents.push(event);
        },
      };
      return handle;
    },
  });
  return { session, events };
}

describe("opencode subagent replay (fixture ACP asli)", () => {
  it("mengisi sesi anak dari kanal child_update dan menutup subagent setelah giliran induk selesai", async () => {
    const fixture = await readFixture();
    const cutoff = firstUsageUpdateIndex(fixture);

    const peer = standardPeer({
      // Prompt hanya selesai setelah notifikasi induk terakhir yang membawa usage_update.
      "session/prompt": (p: FakePeer, m: RpcMessage) => {
        for (const line of fixture.slice(0, cutoff + 1)) p.notify(line.method, line.params);
        p.reply(m, promptResult());
      },
    });
    const opens: ExternalChildSessionInput[] = [];
    const childEvents: SessionEvent[] = [];
    const { session, events } = createSession(peer, opens, childEvents);

    const receipt = session.admitPrompt("use the subagent tool to read CATATAN.md and summarize", {
      traceContext,
      model: FREE_MODEL,
    });
    expect(receipt.kind).toBe("started");
    if (receipt.kind === "started") await receipt.completion;

    const parentTurnComplete = ofType(events, SessionEventType.TurnComplete);
    expect(parentTurnComplete).toHaveLength(1);

    // Giliran induk sudah selesai; sisa notifikasi anak tetap harus masuk ke sesi anak.
    for (const line of fixture.slice(cutoff + 1)) peer.notify(line.method, line.params);

    await until(
      () => ofType(childEvents, SessionEventType.TurnComplete).length === 1,
      "child TurnComplete",
    );
    await until(
      () => ofType(events, SessionEventType.SubagentStopped).length === 1,
      "parent SubagentStopped",
    );

    // Satu SubagentSpawned dengan childSessionId dan background: true.
    const spawned = ofType(events, SessionEventType.SubagentSpawned);
    expect(spawned).toHaveLength(1);
    expect(opens).toHaveLength(1);
    const childSessionId = opens[0]!.childSessionId;
    expect(payload(spawned[0]!)).toMatchObject({
      background: true,
      childSessionId,
    });

    // Handle anak menerima giliran lengkap dengan sessionId anak.
    const childTypes = childEvents.map((event) => event.type);
    expect(childTypes[0]).toBe(SessionEventType.TurnStarted);
    // Dua tool anak (read + shell) dari fixture; urutan event tidak diikat oleh tes ini.
    expect(
      childEvents
        .filter((event) => event.type === SessionEventType.ToolCallScheduled)
        .map((event) => payload(event).toolName)
        .sort(),
    ).toEqual(["Bash", "Read"]);
    const streamed = childEvents
      .filter((event) => event.type === SessionEventType.ModelStreaming)
      .map((event) => payload(event).delta as string)
      .filter((delta) => delta !== "")
      .join("");
    expect(streamed).toContain("Fungu adalah fork ZCode");
    expect(childEvents.every((event) => event.sessionId === childSessionId)).toBe(true);

    const childComplete = childEvents.at(-1)!;
    expect(childComplete.type).toBe(SessionEventType.TurnComplete);
    expect(payload(childComplete)).toMatchObject({ resultType: "success" });
    expect(payload(childComplete).response).toContain("Fungu adalah fork ZCode");

    // SubagentStopped success datang setelah giliran induk selesai.
    const stopped = ofType(events, SessionEventType.SubagentStopped)[0]!;
    expect(events.indexOf(stopped)).toBeGreaterThan(events.indexOf(parentTurnComplete[0]!));
    expect(payload(stopped)).toMatchObject({
      status: "success",
      childSessionId,
    });

    await session.close();
  });
});
