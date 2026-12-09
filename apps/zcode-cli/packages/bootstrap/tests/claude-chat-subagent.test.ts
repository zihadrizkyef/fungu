// Fungu: subagent Claude memakai proses CLI yang sama; baris ber-tanda `parent_tool_use_id`
// dipetakan ke SubagentSpawned/SubagentMessage/SubagentStopped sesi induk sehingga kartu Agent
// menampilkan aktivitas live (docs/fungu/subagent-aktivitas-claude.md).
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
import { stripSubagentHandBack } from "../src/claude-cli-runtime/claudeChatSubagent.js";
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

const traceContext = { traceId: "trc_subagent" } as TraceContext;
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

const taskToolUse = (toolUseId: string, parentToolUseId?: string) => ({
  type: "assistant",
  session_id: "claude_1",
  ...(parentToolUseId ? { parent_tool_use_id: parentToolUseId } : {}),
  message: {
    id: "msg_task",
    content: [
      {
        type: "tool_use",
        id: toolUseId,
        name: "Task",
        input: {
          description: "Cari berkas terkait",
          prompt: "telusuri repo",
          subagent_type: "Explore",
        },
      },
    ],
  },
});

const childText = (text: string, parentToolUseId: string) => ({
  type: "assistant",
  session_id: "claude_1",
  parent_tool_use_id: parentToolUseId,
  message: { id: "msg_child_text", content: [{ type: "text", text }] },
});

const childToolUse = (toolUseId: string, parentToolUseId: string) => ({
  type: "assistant",
  session_id: "claude_1",
  parent_tool_use_id: parentToolUseId,
  message: {
    id: "msg_child_tool",
    content: [
      { type: "tool_use", id: toolUseId, name: "Read", input: { file_path: "src/a.ts" } },
    ],
  },
});

const toolResult = (toolUseId: string, text: string, parentToolUseId?: string) => ({
  type: "user",
  session_id: "claude_1",
  ...(parentToolUseId ? { parent_tool_use_id: parentToolUseId } : {}),
  message: {
    content: [{ type: "tool_result", tool_use_id: toolUseId, content: text }],
  },
});

const resultLine = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "selesai",
  session_id: "claude_1",
  total_cost_usd: 0,
  usage: { input_tokens: 1, output_tokens: 2 },
};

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

const payloadOf = (event: SessionEvent): Record<string, unknown> =>
  event.payload as Record<string, unknown>;

describe("claude chat subagent activity", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("Task top-level → SubagentSpawned, aktivitas anak → SubagentMessage, hasil → SubagentStopped", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();

    feed(child, [taskToolUse("toolu_task")]);
    await settle();

    const spawnedEvent = events.find((event) => event.type === SessionEventType.SubagentSpawned);
    expect(spawnedEvent).toBeDefined();
    expect(payloadOf(spawnedEvent!)).toMatchObject({
      parentToolCallId: "tool_toolu_task",
      agentType: "Explore",
      description: "Cari berkas terkait",
    });

    feed(child, [
      childText("Saya cek dulu.", "toolu_task"),
      childToolUse("toolu_child", "toolu_task"),
    ]);
    await settle();

    const messages = events
      .filter((event) => event.type === SessionEventType.SubagentMessage)
      .map((event) => String(payloadOf(event).text));
    expect(messages.join("")).toContain("Saya cek dulu.");
    expect(messages.join("")).toContain("▸ Read · src/a.ts");

    feed(child, [toolResult("toolu_child", "isi berkas", "toolu_task")]);
    feed(child, [toolResult("toolu_task", "hasil akhir subagent")]);
    await settle();

    const stopped = events.find((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toBeDefined();
    expect(payloadOf(stopped!)).toMatchObject({
      parentToolCallId: "tool_toolu_task",
      status: "success",
    });
    // Ringkasan akhir tidak menimpa log aktivitas yang sudah terkumpul.
    expect(payloadOf(stopped!)).not.toHaveProperty("summaryText");
  });

  it("pesan anak yang dikirim ulang tidak menggandakan teks", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();

    feed(child, [childText("Halo dunia", "toolu_task")]);
    await settle();
    feed(child, [childText("Halo dunia", "toolu_task")]);
    await settle();

    const text = events
      .filter((event) => event.type === SessionEventType.SubagentMessage)
      .map((event) => String(payloadOf(event).text))
      .join("");
    expect(text.match(/Halo dunia/gu)).toHaveLength(1);
  });

  it("Task bersarang berbagi baris subagent induk", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();

    feed(child, [taskToolUse("toolu_nested", "toolu_task")]);
    await settle();
    const spawnEvents = events.filter(
      (event) => event.type === SessionEventType.SubagentSpawned,
    );
    // Hanya Task top-level yang punya baris; Task bersarang jadi baris log.
    expect(spawnEvents).toHaveLength(1);

    feed(child, [childText("teks dari subagent bersarang", "toolu_nested")]);
    await settle();
    const text = events
      .filter((event) => event.type === SessionEventType.SubagentMessage)
      .map((event) => String(payloadOf(event).text))
      .join("");
    expect(text).toContain("teks dari subagent bersarang");
    expect(text).toContain("▸ Task");
  });

  it("giliran dihentikan saat subagent masih berjalan → SubagentStopped(cancelled)", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();

    session.stopTurn();
    feed(child, [resultLine]);
    await settle();

    const stopped = events.find((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toBeDefined();
    expect(payloadOf(stopped!).status).toBe("cancelled");
  });
});

describe("sesi anak subagent Claude (H5)", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  const childSessionIdOf = (agentId: string) => `sess_subagent_${agentId}`;

  /**
   * Sesi induk dengan `openChildSession` palsu. Pembukaan sesi ditahan sampai tes memanggil
   * `resolveOpen()`/`rejectOpen()`, supaya urutan penahanan bisa diperiksa.
   */
  function createChildSession(options: { failOpen?: boolean } = {}) {
    const events: SessionEvent[] = [];
    const childEvents: SessionEvent[] = [];
    const opens: Array<{
      input: ExternalChildSessionInput;
      resolve: () => void;
      reject: (error: unknown) => void;
    }> = [];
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
      openChildSession: (input) =>
        new Promise((resolve, reject) => {
          opens.push({
            input,
            resolve: () =>
              resolve({
                sessionId: input.childSessionId,
                appendEvent: async (event) => {
                  childEvents.push(event);
                },
              }),
            reject,
          });
          if (options.failOpen) reject(new Error("open gagal"));
        }),
    });
    const child = spawned[spawned.length - 1];
    return {
      session,
      events,
      child,
      childEvents,
      opens,
      resolveOpen: () => opens[0]?.resolve(),
    };
  }

  const childAssistantText = (messageId: string, text: string, parentToolUseId: string) => ({
    type: "assistant",
    session_id: "claude_1",
    parent_tool_use_id: parentToolUseId,
    message: { id: messageId, content: [{ type: "text", text }] },
  });

  const childAssistantTool = (
    messageId: string,
    toolUseId: string,
    parentToolUseId: string,
  ) => ({
    type: "assistant",
    session_id: "claude_1",
    parent_tool_use_id: parentToolUseId,
    message: {
      id: messageId,
      content: [
        { type: "tool_use", id: toolUseId, name: "Read", input: { file_path: "src/a.ts" } },
      ],
    },
  });

  it("SubagentSpawned membawa childSessionId dan di-append setelah openChildSession selesai", async () => {
    const { session, events, child, opens } = createChildSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();

    feed(child, [taskToolUse("toolu_task")]);
    await settle();

    expect(opens).toHaveLength(1);
    expect(opens[0]!.input.childSessionId).toBe(childSessionIdOf("tool_toolu_task"));
    // Record sesi anak belum ada, jadi SubagentSpawned belum boleh terkirim.
    expect(events.some((event) => event.type === SessionEventType.SubagentSpawned)).toBe(false);

    opens[0]!.resolve();
    await settle();

    const spawnedEvent = events.find((event) => event.type === SessionEventType.SubagentSpawned);
    expect(spawnedEvent).toBeDefined();
    expect(payloadOf(spawnedEvent!)).toMatchObject({
      parentToolCallId: "tool_toolu_task",
      childSessionId: childSessionIdOf("tool_toolu_task"),
    });
  });

  it("id ToolCallScheduled Agent sama dengan parentToolCallId subagent (bukan awalan ganda)", async () => {
    const { session, events, child, resolveOpen } = createChildSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();
    resolveOpen();
    await settle();

    const spawned = events.find((event) => event.type === SessionEventType.SubagentSpawned);
    const scheduled = events.find(
      (event) =>
        event.type === SessionEventType.ToolCallScheduled &&
        payloadOf(event).toolName === "Task",
    );
    expect(spawned).toBeDefined();
    expect(scheduled).toBeDefined();
    // Regresi: dulu id baris tool Agent menjadi `tool_tool_toolu_task` (awalan dobel)
    // sehingga proyeksi tidak bisa memasangkan baris subagent dan kartu tidak bisa dibuka.
    expect(payloadOf(scheduled!).toolCallId).toBe("tool_toolu_task");
    expect(payloadOf(scheduled!).toolCallId).toBe(payloadOf(spawned!).parentToolCallId);
  });

  it("teks dan tool anak masuk ke handle anak, tanpa SubagentMessage di sesi induk", async () => {
    const { session, events, child, childEvents, resolveOpen } = createChildSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();
    resolveOpen();
    await settle();

    feed(child, [childAssistantText("msg_child_1", "Saya cek dulu.", "toolu_task")]);
    await settle();
    feed(child, [childAssistantTool("msg_child_2", "toolu_child", "toolu_task")]);
    await settle();
    feed(child, [toolResult("toolu_child", "isi berkas", "toolu_task")]);
    await settle();

    expect(events.filter((event) => event.type === SessionEventType.SubagentMessage)).toHaveLength(
      0,
    );
    expect(childEvents.length).toBeGreaterThan(0);
    expect(
      childEvents.every((event) => event.sessionId === childSessionIdOf("tool_toolu_task")),
    ).toBe(true);
    const types = childEvents.map((event) => event.type);
    expect(types).toContain(SessionEventType.TurnStarted);
    expect(types).toContain(SessionEventType.ToolCallScheduled);
    expect(types).toContain(SessionEventType.ToolCallResult);

    const streamingText = childEvents
      .filter((event) => event.type === SessionEventType.ModelStreaming)
      .map((event) => String(payloadOf(event).delta ?? ""))
      .join("");
    expect(streamingText).toBe("Saya cek dulu.");
  });

  it("SubagentStopped membawa childSessionId dan menutup transkrip anak", async () => {
    const { session, events, child, childEvents, resolveOpen } = createChildSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();
    resolveOpen();
    await settle();

    feed(child, [childAssistantText("msg_child_1", "laporan kecil", "toolu_task")]);
    await settle();
    feed(child, [toolResult("toolu_task", "hasil akhir subagent")]);
    await settle();

    const stopped = events.find((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toBeDefined();
    expect(payloadOf(stopped!)).toMatchObject({
      parentToolCallId: "tool_toolu_task",
      status: "success",
      childSessionId: childSessionIdOf("tool_toolu_task"),
    });
    expect(childEvents.at(-1)?.type).toBe(SessionEventType.TurnComplete);
  });

  it("baris induk [Subagent hand-back] (CLI lama) → laporan ke transkrip anak, bukan pesan user", async () => {
    const { session, events, child, childEvents, resolveOpen } = createChildSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();
    resolveOpen();
    await settle();

    // tool_result induk hanya pointer dan datang sebelum laporan → penutupan ditunda.
    feed(child, [toolResult("toolu_task", "  This agent's report was delivered as a message.")]);
    await settle();
    expect(events.some((event) => event.type === SessionEventType.SubagentStopped)).toBe(false);

    // Versi CLI lama mengirim laporan sebagai baris INDUK berbingkai, tanpa parent_tool_use_id.
    feed(child, [
      {
        type: "user",
        session_id: "claude_1",
        message: {
          content: [
            {
              type: "text",
              text:
                "<agent-message from='x'>\n[Subagent hand-back] The text below is the final report " +
                "of a subagent.\nThe report follows:\n  LAPORAN LAMA\n</agent-message>",
            },
          ],
        },
      },
    ]);
    await settle();

    const streamingText = childEvents
      .filter((event) => event.type === SessionEventType.ModelStreaming)
      .map((event) => String(payloadOf(event).delta ?? ""))
      .join("");
    expect(streamingText).toContain("LAPORAN LAMA");
    // Baris handback induk tidak boleh menjadi pesan user biasa / ringkasan kartu.
    expect(events.filter((event) => event.type === SessionEventType.SubagentMessage)).toHaveLength(
      0,
    );

    const stopped = events.filter((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(payloadOf(stopped[0]!)).toMatchObject({
      status: "success",
      childSessionId: childSessionIdOf("tool_toolu_task"),
    });
    expect(String(payloadOf(stopped[0]!).result)).toBe("LAPORAN LAMA");
    expect(childEvents.at(-1)?.type).toBe(SessionEventType.TurnComplete);
  });

  it("openChildSession menolak → SubagentSpawned tanpa childSessionId dan aktivitas kembali ke SubagentMessage", async () => {
    const { session, events, child, childEvents } = createChildSession({ failOpen: true });
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();

    feed(child, [taskToolUse("toolu_task")]);
    await settle();
    feed(child, [childAssistantText("msg_child_1", "aktivitas lama", "toolu_task")]);
    await settle();

    const spawnedEvent = events.find((event) => event.type === SessionEventType.SubagentSpawned);
    expect(spawnedEvent).toBeDefined();
    expect(payloadOf(spawnedEvent!)).not.toHaveProperty("childSessionId");
    expect(childEvents).toHaveLength(0);
    const messages = events
      .filter((event) => event.type === SessionEventType.SubagentMessage)
      .map((event) => String(payloadOf(event).text))
      .join("");
    expect(messages).toContain("aktivitas lama");
  });

  it("hentikan pengguna tetap menutup transkrip anak yang pendingFinish", async () => {
    const { session, events, child, childEvents, resolveOpen } = createChildSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();
    resolveOpen();
    await settle();

    // tool_result induk hanya pointer → pendingFinish (transkrip anak belum berteks).
    feed(child, [toolResult("toolu_task", "  This agent's report was delivered as a message.")]);
    await settle();
    expect(events.some((event) => event.type === SessionEventType.SubagentStopped)).toBe(false);

    session.stopTurn();
    feed(child, [resultLine]);
    await settle();

    const stopped = events.filter((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(payloadOf(stopped[0]!).status).toBe("cancelled");
    const complete = childEvents.at(-1);
    expect(complete?.type).toBe(SessionEventType.TurnComplete);
    expect(payloadOf(complete!).resultType).toBe("cancelled");

    // Baris laporan yang telat tidak boleh menulis ulang ke transkrip yang sudah ditutup.
    const countAfterCancel = childEvents.length;
    feed(child, [
      {
        type: "assistant",
        session_id: "claude_1",
        parent_tool_use_id: "toolu_task",
        message: {
          id: "msg_late_handback",
          content: [
            { type: "tool_use", id: "toolu_late", name: "SubagentHandback", input: { message: "TELAT" } },
          ],
        },
      },
    ]);
    await settle();
    expect(childEvents).toHaveLength(countAfterCancel);
    expect(events.filter((event) => event.type === SessionEventType.SubagentStopped)).toHaveLength(
      1,
    );
  });

  it("proses CLI mati menutup sisa anak yang menunggu laporan setelah result induk", async () => {
    const { session, events, child, childEvents, resolveOpen } = createChildSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();
    feed(child, [taskToolUse("toolu_task")]);
    await settle();
    resolveOpen();
    await settle();

    feed(child, [toolResult("toolu_task", "  This agent's report was delivered as a message.")]);
    feed(child, [resultLine]);
    await settle();

    // Giliran induk selesai tanpa menutup transkrip anak (laporan bisa datang setelah result).
    expect(events.filter((event) => event.type === SessionEventType.TurnComplete)).toHaveLength(1);
    expect(events.some((event) => event.type === SessionEventType.SubagentStopped)).toBe(false);
    expect(childEvents.at(-1)?.type).not.toBe(SessionEventType.TurnComplete);

    child.emit("close", 1, null);
    await settle();

    const stopped = events.filter((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toHaveLength(1);
    expect(payloadOf(stopped[0]!).status).toBe("failed");
    const lastChild = childEvents.at(-1);
    expect(lastChild?.type).toBe(SessionEventType.TurnError);
  });
});

describe("ringkasan kartu subagent Claude", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  const handbackToolUse = (message: string, parentToolUseId: string) => ({
    type: "assistant",
    session_id: "claude_1",
    parent_tool_use_id: parentToolUseId,
    message: {
      id: "msg_child_handback",
      content: [
        {
          type: "tool_use",
          id: "toolu_handback",
          name: "SubagentHandback",
          input: { message },
        },
      ],
    },
  });

  const handbackPointer = (agentId: string) =>
    `  This agent's report was delivered to you as a message from "${agentId}" (its ` +
    `SubagentHandback call). Read it there; it is not repeated here.\n  agentId: ${agentId}\n  <usage>1</usage>`;

  it("stripSubagentHandBack membuang bingkai dan indentasi laporan", () => {
    const framed =
      "<agent-message from='x'>\n[Subagent hand-back] The text below is the final report of a " +
      "subagent.\nThe report follows:\n  Baris satu\n  Baris dua\n</agent-message>";
    expect(stripSubagentHandBack(framed)).toBe("Baris satu\nBaris dua");
  });

  it("stripSubagentHandBack mengembalikan teks tanpa bingkai apa adanya", () => {
    const plain = "Laporan biasa tanpa bingkai.";
    expect(stripSubagentHandBack(plain)).toBe(plain);
  });

  it("stripSubagentHandBack mengembalikan teks apa adanya bila penanda akhir hilang", () => {
    const partial = "[Subagent hand-back] Teks tanpa penanda akhir";
    expect(stripSubagentHandBack(partial)).toBe(partial);
  });

  it("laporan SubagentHandback menjadi ringkasan kartu, bukan baris tool", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("pakai subagent", { traceContext });
    await settle();

    feed(child, [taskToolUse("toolu_task")]);
    await settle();

    feed(child, [handbackToolUse("LAPORAN", "toolu_task")]);
    await settle();

    feed(child, [toolResult("toolu_task", handbackPointer("tool_toolu_task"))]);
    await settle();

    const stopped = events.find((event) => event.type === SessionEventType.SubagentStopped);
    expect(stopped).toBeDefined();
    expect(payloadOf(stopped!).result).toBe("LAPORAN");

    const messages = events
      .filter((event) => event.type === SessionEventType.SubagentMessage)
      .map((event) => String(payloadOf(event).text));
    expect(messages.join("")).not.toContain("SubagentHandback");
  });
});
