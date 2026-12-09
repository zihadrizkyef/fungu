// Fungu: replay urutan stream Claude 2.1.335 yang direkam 2026-12-09 dengan mode Fungu
// (`-p --input-format stream-json --output-format stream-json --verbose --include-partial-messages`).
// Fixture disanitasi dari run built-in `general-purpose`: subagent TIDAK menulis teks bebas;
// laporannya ada di baris anak `tool_use SubagentHandback.input.message`, lalu diulang di
// `system/task_notification.handback_report.text`. Tool_result induk hanya memuat pointer.
// Tes ini mengunci urutan nyata itu agar panel anak tidak lagi kosong (docs/fungu/subagent-panel-claude.md, H7).
import { EventEmitter } from "node:events";
import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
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
  pid = 4545;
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

const traceContext = { traceId: "trc_builtin_replay" } as TraceContext;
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

const FIXTURE_URL = new URL("./fixtures/claude-subagent-builtin-stream.jsonl", import.meta.url);
const REPORT =
  "Rapat menunda peluncuran dua minggu karena pengujian belum selesai. Tim QA menemukan tiga " +
  "bug kritis pada modul pembayaran. Anggaran pemasaran dipotong sepuluh persen. Pemilik fitur " +
  "notifikasi berganti dari Budi ke Sari. Pelatihan pengguna diadakan dua sesi daring.";
const CHILD_SESSION_ID = "sess_subagent_tool_toolu_builtin_agent";

async function readFixtureLines(): Promise<string[]> {
  const content = await readFile(FIXTURE_URL, "utf8");
  return content.split(/\r?\n/u).filter((line) => line.trim() !== "");
}

/** Buang hanya baris handback anak (tool_use + tool_result); task_notification tetap ada. */
function withoutHandbackChildLines(lines: string[]): string[] {
  return lines.filter(
    (line) =>
      !line.includes('"name":"SubagentHandback"') &&
      !line.includes('"tool_use_id":"toolu_builtin_handback"'),
  );
}

/** Buang baris `system/task_notification` (untuk menguji penutupan oleh handback saja). */
function withoutTaskNotification(lines: string[]): string[] {
  return lines.filter((line) => {
    const raw = JSON.parse(line) as { type?: string; subtype?: string };
    return !(raw.type === "system" && raw.subtype === "task_notification");
  });
}

function hasParentAgentResult(lines: string[]): boolean {
  return lines.some((line) => {
    const raw = JSON.parse(line) as {
      type?: string;
      parent_tool_use_id?: string | null;
      message?: { content?: Array<{ type?: string; tool_use_id?: string }> };
    };
    return (
      raw.type === "user" &&
      (raw.parent_tool_use_id ?? null) === null &&
      (raw.message?.content ?? []).some(
        (block) => block.type === "tool_result" && block.tool_use_id === "toolu_builtin_agent",
      )
    );
  });
}

/** Pindahkan tool_result induk ke sebelum baris handback anak (urutan pendingFinish). */
function parentResultBeforeHandback(lines: string[]): string[] {
  const parentResultIndex = lines.findIndex((line) => {
    const raw = JSON.parse(line) as {
      type?: string;
      parent_tool_use_id?: string | null;
      message?: { content?: Array<{ type?: string; tool_use_id?: string }> };
    };
    return (
      raw.type === "user" &&
      (raw.parent_tool_use_id ?? null) === null &&
      (raw.message?.content ?? []).some(
        (block) => block.type === "tool_result" && block.tool_use_id === "toolu_builtin_agent",
      )
    );
  });
  expect(parentResultIndex).toBeGreaterThan(0);
  const parentResult = lines[parentResultIndex]!;
  const rest = lines.filter((_line, index) => index !== parentResultIndex);
  const handbackIndex = rest.findIndex((line) => {
    const raw = JSON.parse(line) as {
      type?: string;
      message?: { content?: Array<{ type?: string; name?: string }> };
    };
    return (
      raw.type === "assistant" &&
      (raw.message?.content ?? []).some(
        (block) => block.type === "tool_use" && block.name === "SubagentHandback",
      )
    );
  });
  expect(handbackIndex).toBeGreaterThan(0);
  return [...rest.slice(0, handbackIndex), parentResult, ...rest.slice(handbackIndex)];
}

/**
 * Urutan subagent latar: `tool_result` Agent (pointer) lalu `result` induk SELESAI lebih dulu,
 * baru semua baris anak (tool, handback, task_notification) menyusul.
 */
function lateChildLinesAfterParentResult(
  lines: string[],
  options: { includeParentResult?: boolean } = {},
): string[] {
  const includeParentResult = options.includeParentResult ?? true;
  const head: string[] = [];
  const late: string[] = [];
  let parentResult = "";
  let resultLine = "";
  for (const line of lines) {
    const raw = JSON.parse(line) as {
      type?: string;
      subtype?: string;
      parent_tool_use_id?: string | null;
      message?: {
        content?: Array<{ type?: string; name?: string; tool_use_id?: string }>;
      };
    };
    const blocks = raw.message?.content ?? [];
    const isParent = (raw.parent_tool_use_id ?? null) === null;
    if (
      raw.type === "assistant" &&
      isParent &&
      blocks.some((block) => block.type === "tool_use" && block.name === "Agent")
    ) {
      head.push(line);
      continue;
    }
    if (raw.type === "system" && raw.subtype === "task_started") {
      head.push(line);
      continue;
    }
    if (
      raw.type === "user" &&
      !isParent &&
      blocks.some((block) => block.type === "text")
    ) {
      head.push(line);
      continue;
    }
    if (
      raw.type === "user" &&
      isParent &&
      blocks.some(
        (block) => block.type === "tool_result" && block.tool_use_id === "toolu_builtin_agent",
      )
    ) {
      parentResult = line;
      continue;
    }
    if (raw.type === "result") {
      resultLine = line;
      continue;
    }
    late.push(line);
  }
  expect(resultLine).not.toBe("");
  if (!includeParentResult) return [...head, resultLine, ...late];
  expect(parentResult).not.toBe("");
  return [...head, parentResult, resultLine, ...late];
}

function createSession(options: { sessionStore?: SessionStorePort } = {}) {
  const events: SessionEvent[] = [];
  const childEvents: SessionEvent[] = [];
  const opens: ExternalChildSessionInput[] = [];
  const session = new ClaudeChatSession({
    sessionId: "ses_builtin" as SessionId,
    workingDirectory: ".",
    model: "haiku",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
    ...(options.sessionStore ? { sessionStore: options.sessionStore } : {}),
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
  const child = spawned[spawned.length - 1]!;
  return { session, events, childEvents, opens, child };
}

const payloadOf = (event: SessionEvent): Record<string, unknown> =>
  event.payload as Record<string, unknown>;

const childTextOf = (childEvents: SessionEvent[]): string =>
  childEvents
    .filter((event) => event.type === SessionEventType.ModelStreaming)
    .map((event) => String(payloadOf(event).delta ?? ""))
    .join("");

async function replay(lines: string[]) {
  const context = createSession();
  context.session.admitPrompt("pakai Agent untuk membaca catatan", { traceContext });
  await settle();
  for (const line of lines) context.child.stdout.emit("data", `${line}\n`);
  await settle();
  return context;
}

describe("replay stream subagent Claude built-in (H7)", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("urutan nyata: handback anak sebelum tool_result induk → laporan masuk sekali", async () => {
    const lines = await readFixtureLines();
    const { events, childEvents, opens } = await replay(lines);

    expect(opens).toHaveLength(1);
    expect(opens[0]!.childSessionId).toBe(CHILD_SESSION_ID);

    const scheduled = childEvents
      .filter((event) => event.type === SessionEventType.ToolCallScheduled)
      .map((event) => String(payloadOf(event).toolName));
    expect(scheduled).toEqual(["Glob", "Read"]);
    expect(scheduled).not.toContain("SubagentHandback");

    const text = childTextOf(childEvents);
    expect(text).toContain(REPORT);
    // task_notification membawa laporan yang sama: tidak boleh digandakan.
    expect(text.split(REPORT)).toHaveLength(2);

    const complete = childEvents.at(-1);
    expect(complete?.type).toBe(SessionEventType.TurnComplete);
    expect(payloadOf(complete!).resultType).toBe("success");
    expect(String(payloadOf(complete!).response)).toContain(REPORT);

    const stopped = events.filter((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(payloadOf(stopped[0]!)).toMatchObject({
      status: "success",
      childSessionId: CHILD_SESSION_ID,
    });
    expect(String(payloadOf(stopped[0]!).result)).toContain(REPORT);
    expect(String(payloadOf(stopped[0]!).result)).not.toContain("Subagent hand-back");
    expect(events.some((event) => event.type === SessionEventType.SubagentMessage)).toBe(false);
  });

  it("handback anak sesudah tool_result induk (pendingFinish) → laporan tetap masuk tanpa event ganda", async () => {
    const lines = parentResultBeforeHandback(await readFixtureLines());
    const { events, childEvents } = await replay(lines);

    const text = childTextOf(childEvents);
    expect(text).toContain(REPORT);
    expect(text.split(REPORT)).toHaveLength(2);

    const complete = childEvents.at(-1);
    expect(complete?.type).toBe(SessionEventType.TurnComplete);
    expect(payloadOf(complete!).resultType).toBe("success");
    expect(String(payloadOf(complete!).response)).toContain(REPORT);

    const stopped = events.filter((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(payloadOf(stopped[0]!)).toMatchObject({
      status: "success",
      childSessionId: CHILD_SESSION_ID,
    });
  });

  it("hanya task_notification (baris handback anak tidak ada) → laporan dari handback_report", async () => {
    const lines = withoutHandbackChildLines(await readFixtureLines());
    const { events, childEvents } = await replay(lines);

    // Baris handback tool_use dan tool_result-nya benar-benar hilang dari fixture.
    expect(lines.some((line) => line.includes('"name":"SubagentHandback"'))).toBe(false);
    expect(lines.some((line) => line.includes('"tool_use_id":"toolu_builtin_handback"'))).toBe(
      false,
    );

    const text = childTextOf(childEvents);
    expect(text).toContain(REPORT);
    expect(text.split(REPORT)).toHaveLength(2);

    const complete = childEvents.at(-1);
    expect(complete?.type).toBe(SessionEventType.TurnComplete);
    expect(String(payloadOf(complete!).response)).toContain(REPORT);

    const stopped = events.filter((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(payloadOf(stopped[0]!)).toMatchObject({ status: "success" });
    expect(String(payloadOf(stopped[0]!).result)).toContain(REPORT);
  });

  it("callID part tool anak dan induk sama dengan toolCallId event ToolCallScheduled", async () => {
    const parts: Array<Record<string, unknown>> = [];
    const store = {
      saveMessage: async () => undefined,
      savePart: async (part: Record<string, unknown>) => {
        parts.push(part);
      },
    } as unknown as SessionStorePort;

    const context = createSession({ sessionStore: store });
    context.session.admitPrompt("pakai Agent untuk membaca catatan", { traceContext });
    await settle();
    for (const line of await readFixtureLines()) {
      context.child.stdout.emit("data", `${line}\n`);
    }
    await settle();

    const eventToolIds = [
      ...context.events,
      ...context.childEvents,
    ]
      .filter((event) => event.type === SessionEventType.ToolCallScheduled)
      .map((event) => String(payloadOf(event).toolCallId));
    const partCallIds = parts
      .filter((part) => part.sessionID === CHILD_SESSION_ID)
      .map((part) => String(part.callID));
    expect(partCallIds).toContain("tool_toolu_builtin_read");
    expect(eventToolIds).toContain("tool_toolu_builtin_read");

    const parentPart = parts.find(
      (part) => part.sessionID === "ses_builtin" && part.callID === "tool_toolu_builtin_agent",
    );
    expect(parentPart).toBeDefined();
    expect(
      context.events.some(
        (event) =>
          event.type === SessionEventType.ToolCallScheduled &&
          payloadOf(event).toolName === "Agent" &&
          payloadOf(event).toolCallId === "tool_toolu_builtin_agent",
      ),
    ).toBe(true);
  });

  it("baris anak + handback setelah result induk → laporan masuk, stopped setelah TurnComplete induk", async () => {
    const lines = lateChildLinesAfterParentResult(await readFixtureLines());
    const { events, childEvents } = await replay(lines);

    const text = childTextOf(childEvents);
    expect(text).toContain(REPORT);
    expect(text.split(REPORT)).toHaveLength(2);

    const scheduled = childEvents
      .filter((event) => event.type === SessionEventType.ToolCallScheduled)
      .map((event) => String(payloadOf(event).toolName));
    expect(scheduled).toEqual(["Glob", "Read"]);

    const childComplete = childEvents.at(-1);
    expect(childComplete?.type).toBe(SessionEventType.TurnComplete);
    expect(payloadOf(childComplete!).resultType).toBe("success");
    expect(String(payloadOf(childComplete!).response)).toContain(REPORT);

    const parentCompleteIndex = events.findIndex(
      (event) => event.type === SessionEventType.TurnComplete,
    );
    const stoppedIndexes = events
      .map((event, index) => (event.type === SessionEventType.SubagentStopped ? index : -1))
      .filter((index) => index >= 0);
    expect(parentCompleteIndex).toBeGreaterThanOrEqual(0);
    expect(stoppedIndexes).toHaveLength(1);
    expect(stoppedIndexes[0]!).toBeGreaterThan(parentCompleteIndex);
    expect(payloadOf(events[stoppedIndexes[0]!]!)).toMatchObject({
      status: "success",
      childSessionId: CHILD_SESSION_ID,
    });
    expect(String(payloadOf(events[stoppedIndexes[0]!]!).result)).toContain(REPORT);
  });

  it("hanya task_notification setelah result induk → laporan dari handback_report, tanpa event ganda", async () => {
    const lines = lateChildLinesAfterParentResult(
      withoutHandbackChildLines(await readFixtureLines()),
    );
    const { events, childEvents } = await replay(lines);

    expect(lines.some((line) => line.includes('"name":"SubagentHandback"'))).toBe(false);

    const text = childTextOf(childEvents);
    expect(text).toContain(REPORT);
    expect(text.split(REPORT)).toHaveLength(2);

    const childComplete = childEvents.at(-1);
    expect(childComplete?.type).toBe(SessionEventType.TurnComplete);
    expect(String(payloadOf(childComplete!).response)).toContain(REPORT);

    const parentCompleteIndex = events.findIndex(
      (event) => event.type === SessionEventType.TurnComplete,
    );
    const stopped = events
      .map((event, index) => ({ event, index }))
      .filter((entry) => entry.event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(stopped[0]!.index).toBeGreaterThan(parentCompleteIndex);
    expect(payloadOf(stopped[0]!.event)).toMatchObject({ status: "success" });
  });

  it("tanpa tool_result Agent: handback anak setelah result menutup transkrip (laporan masuk sekali)", async () => {
    const lines = lateChildLinesAfterParentResult(
      withoutTaskNotification(await readFixtureLines()),
      { includeParentResult: false },
    );
    // Urutan yang diuji benar-benar tidak punya tool_result Agent.
    expect(hasParentAgentResult(lines)).toBe(false);
    expect(lines.some((line) => line.includes('"name":"SubagentHandback"'))).toBe(true);

    const { events, childEvents } = await replay(lines);

    const text = childTextOf(childEvents);
    expect(text).toContain(REPORT);
    expect(text.split(REPORT)).toHaveLength(2);

    const childComplete = childEvents.at(-1);
    expect(childComplete?.type).toBe(SessionEventType.TurnComplete);
    expect(payloadOf(childComplete!).resultType).toBe("success");
    expect(String(payloadOf(childComplete!).response)).toContain(REPORT);

    const parentCompleteIndex = events.findIndex(
      (event) => event.type === SessionEventType.TurnComplete,
    );
    const stopped = events
      .map((event, index) => ({ event, index }))
      .filter((entry) => entry.event.type === SessionEventType.SubagentStopped);
    expect(parentCompleteIndex).toBeGreaterThanOrEqual(0);
    expect(stopped).toHaveLength(1);
    expect(stopped[0]!.index).toBeGreaterThan(parentCompleteIndex);
    expect(payloadOf(stopped[0]!.event)).toMatchObject({
      status: "success",
      childSessionId: CHILD_SESSION_ID,
    });
  });

  it("tanpa tool_result Agent: hanya task_notification terminal yang menutup transkrip", async () => {
    const lines = lateChildLinesAfterParentResult(
      withoutHandbackChildLines(await readFixtureLines()),
      { includeParentResult: false },
    );
    expect(hasParentAgentResult(lines)).toBe(false);
    expect(lines.some((line) => line.includes('"name":"SubagentHandback"'))).toBe(false);

    const { events, childEvents } = await replay(lines);

    const text = childTextOf(childEvents);
    expect(text).toContain(REPORT);
    expect(text.split(REPORT)).toHaveLength(2);

    const childComplete = childEvents.at(-1);
    expect(childComplete?.type).toBe(SessionEventType.TurnComplete);
    expect(String(payloadOf(childComplete!).response)).toContain(REPORT);

    const parentCompleteIndex = events.findIndex(
      (event) => event.type === SessionEventType.TurnComplete,
    );
    const stopped = events
      .map((event, index) => ({ event, index }))
      .filter((entry) => entry.event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(stopped[0]!.index).toBeGreaterThan(parentCompleteIndex);
    expect(payloadOf(stopped[0]!.event)).toMatchObject({ status: "success" });
  });
});
