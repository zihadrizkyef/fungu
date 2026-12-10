// Fungu: Qwen Code CLI sebagai mesin luar ACP (docs/fungu/qwen-cli.md, Q7). `qwen --acp` dimock
// oleh peer ACP tiruan (qwen-acp-fake-peer.ts) dengan bentuk pesan nyata probe Q0; tidak ada
// proses nyata. Cakupan Q7: prompt → teks stream → TurnComplete, mode eksplisit setelah
// `session/new` (default binary `auto` tidak boleh diandalkan), ganti model lewat
// `session/set_config_option`, `tool_call_update` tanpa `status` aman, sesi hilang `-32002`,
// auth `-32000` → needsLogin, parser config bentuk Qwen (`session/load` = `{modes, models}`),
// replay load ditelan, dan judul: diteruskan bila `session_info_update` tiba, tidak pernah
// ditulis engine bila absen (fallback judul dari prompt pertama tetap milik core).
// Pemetaan tool final = Q8, izin/mode final = Q9, resume penuh = Q10.
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  type Logger,
  type MessageWithParts,
  type SessionEvent,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import { QwenNotInstalledError } from "@zcode/shared/qwen-cli/node";
import { AcpEngineSession, createAcpController } from "../src/acp-engine/index.js";
import { qwenExternalEngine } from "../src/qwen-cli-runtime/engine.js";
import { parseQwenConfig, qwenDescriptor } from "../src/qwen-cli-runtime/index.js";
import {
  QWEN_AVAILABLE_MODELS,
  QWEN_FLASH_MODEL,
  QWEN_MAX_MODEL,
  REPLAYED_ANSWER,
  REPLAYED_QUESTION,
  replayQwenHistory,
  standardQwenPeer,
  type QwenFakePeer,
  type RpcMessage,
} from "./qwen-acp-fake-peer.js";

const traceContext = { traceId: "trc_q1" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;
const sessionId = "ses_qw_1" as SessionId;

function createSession(peer: QwenFakePeer, extra: { resume?: string } = {}) {
  const events: SessionEvent[] = [];
  const ids: string[] = [];
  const session = new AcpEngineSession(qwenDescriptor, {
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
    onEngineSessionId: (id) => ids.push(id),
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

/** Q0: result prompt Qwen tidak teramati membawa `usage` — pembacaan harus lenient. */
const promptResult = (stopReason = "end_turn") => ({ stopReason });

const text = (sid: string, chunk: string) => ({
  sessionUpdate: "agent_message_chunk",
  messageId: "msg_1",
  content: { type: "text", text: chunk },
});

function answering(chunks: string[]) {
  return (p: QwenFakePeer, m: RpcMessage) => {
    const sid = String(m.params?.sessionId);
    for (const chunk of chunks) p.update(sid, text(sid, chunk));
    p.reply(m, promptResult());
  };
}

/** In-memory store minimal: cukup untuk entri id sesi engine (pola tes opencode). */
function memoryStore(history: readonly MessageWithParts[] = []) {
  type Entry = { id: string; sessionID: SessionId; type: string; data: Record<string, unknown> };
  const entries: Entry[] = [];
  const store = {
    messages: async () => [...history],
    saveMessage: async () => undefined,
    savePart: async () => undefined,
    saveSessionEntry: async (entry: Entry) => {
      const index = entries.findIndex((item) => item.id === entry.id);
      if (index >= 0) entries[index] = entry;
      else entries.push(entry);
    },
    sessionEntries: async ({ type }: { type?: string }) =>
      entries.filter((entry) => !type || entry.type === type),
  } as unknown as SessionStorePort;
  return { store, entries };
}

const selection = { providerId: "qwen-cli", modelId: QWEN_MAX_MODEL };

function createController(
  peer: QwenFakePeer,
  extra: { sessionStore?: SessionStorePort; persistTitle?: (title: string) => Promise<void> } = {},
) {
  const events: SessionEvent[] = [];
  const controller = createAcpController(
    qwenDescriptor,
    {
      sessionId,
      workingDirectory: process.cwd(),
      traceContext,
      appendEvent: async (event) => {
        events.push(event);
      },
      readProjection: async () => ({}) as never,
      logger,
      ...(extra.sessionStore ? { sessionStore: extra.sessionStore } : {}),
      ...(extra.persistTitle ? { persistGeneratedTitle: extra.persistTitle } : {}),
    },
    { start: peer.start },
  );
  return { controller, events };
}

describe("qwen runtime: engine terdaftar", () => {
  it("exposes the qwen-cli provider facts and handles its own selection only", () => {
    expect(qwenExternalEngine.providerId).toBe("qwen-cli");
    expect(qwenExternalEngine.agentName).toBe("qwen-cli");
    expect(qwenExternalEngine.agentLabel).toBe("Qwen");
    const peer = standardQwenPeer();
    const { controller } = createController(peer);
    expect(controller.handles(selection)).toBe(true);
    expect(controller.handles({ providerId: "opencode-acp", modelId: "x" })).toBe(false);
    expect(qwenDescriptor.initializeParams).not.toHaveProperty("_meta");
    void controller.close();
  });
});

describe("qwen runtime: giliran dasar", () => {
  it("streams an answer in event order and stores the qwen session id", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["po", "ng"]) });
    const { session, events, ids } = createSession(peer);

    const receipt = session.admitPrompt("reply with pong", {
      traceContext,
      model: QWEN_FLASH_MODEL,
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
      providerId: "qwen-cli",
      modelId: QWEN_FLASH_MODEL,
    });
    const complete = payload(events.at(-1)!);
    expect(complete.response).toBe("pong");
    expect(complete.resultType).toBe("success");
    expect(ids).toEqual(["qwen-ses-fake1"]);
    // Handshake, ganti model, lalu mode eksplisit (default binary `auto` tidak diandalkan), prompt.
    expect(peer.methods()).toEqual([
      "initialize",
      "session/new",
      "session/set_config_option",
      "session/set_config_option",
      "session/prompt",
    ]);
    const setModel = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "model",
    )!;
    expect(setModel.params).toMatchObject({ configId: "model", value: QWEN_FLASH_MODEL });
    expect(peer.spawns[0]?.cwd).toBe(process.cwd());
    await session.close();
  });

  it("sets the mode explicitly after session/new because the binary default is auto", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    const { session } = createSession(peer);
    // Tanpa model: model aktif engine dipertahankan, tidak ada switch model.
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    const modeCall = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "mode",
    );
    // Policy default Fungu (mode absent) → approval mode `default`, bukan `auto` bawaan binary.
    expect(modeCall?.params).toMatchObject({ configId: "mode", value: "default" });
    const promptIndex = peer.methods().indexOf("session/prompt");
    const modeIndex = peer.methods().indexOf("session/set_config_option");
    expect(modeIndex).toBeGreaterThan(-1);
    expect(modeIndex).toBeLessThan(promptIndex);
    expect(
      peer.received.some(
        (m) => m.method === "session/set_config_option" && m.params?.configId === "model",
      ),
    ).toBe(false);
    await session.close();
  });

  it("applies the plan policy as the qwen plan mode before the prompt", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["plan"]) });
    const { session } = createSession(peer);
    session.setPolicy(qwenDescriptor.policyFromSessionMode("plan"));
    const receipt = session.admitPrompt("plan it", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    const modeCall = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "mode",
    );
    expect(modeCall?.params).toMatchObject({ configId: "mode", value: "plan" });
    await session.close();
  });
});

describe("qwen runtime: model", () => {
  it("refuses a model outside the qwen list with fungu.qwen.modelNotFound", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["no"]) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, model: "qwen9-ultra(unknown)" });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).not.toContain("session/prompt");
    const error = payload(ofType(events, SessionEventType.TurnError)[0]!).error;
    expect(error.code).toBe("fungu.qwen.modelNotFound");
    expect(error.type).toBe("fungu.qwen.error");
    await session.close();
  });

  it("parses the session/load result {modes, models} so a resumed session can still switch model", async () => {
    const peer = standardQwenPeer({
      "session/load": (p, m) => {
        replayQwenHistory(p, String(m.params?.sessionId));
        p.reply(m, p.loadResult());
      },
      "session/prompt": answering(["new answer"]),
    });
    const { session, events } = createSession(peer, { resume: "qwen-ses-old" });
    const receipt = session.admitPrompt("again", { traceContext, model: QWEN_FLASH_MODEL });
    if (receipt.kind === "started") await receipt.completion;

    const load = peer.received.find((m) => m.method === "session/load")!;
    expect(load.params).toMatchObject({
      sessionId: "qwen-ses-old",
      cwd: process.cwd(),
      mcpServers: [],
    });
    expect(peer.methods()).not.toContain("session/new");
    // Result load bukan configOptions (bentuk opencode) — parser Qwen membaca models/modes,
    // jadi flash ada di daftar dan switch benar-benar dikirim.
    const setModel = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "model",
    );
    expect(setModel?.params).toMatchObject({ configId: "model", value: QWEN_FLASH_MODEL });
    // Replay riwayat Qwen (termasuk user_message_chunk) ditelan: Fungu sudah punya transkrip.
    const response = payload(events.at(-1)!).response as string;
    expect(response).toBe("new answer");
    expect(response).not.toContain(REPLAYED_QUESTION);
    expect(response).not.toContain(REPLAYED_ANSWER);
    expect(session.resumeFailed).toBe(false);
    const prompt = peer.received.find((m) => m.method === "session/prompt")!;
    expect(prompt.params?.sessionId).toBe("qwen-ses-old");
    await session.close();
  });

  it("parseQwenConfig reads all three Q0 shapes and tolerates unknown config options", () => {
    const peer = standardQwenPeer();
    // Bentuk 1: session/new — models/modes + configOptions dengan options array string polos.
    const fromNew = parseQwenConfig(peer.sessionNewResult(), {
      modelIds: [],
      currentModelId: null,
      currentModeId: null,
    });
    expect(fromNew.modelIds).toEqual(QWEN_AVAILABLE_MODELS.map((model) => model.modelId));
    expect(fromNew.currentModelId).toBe(QWEN_MAX_MODEL);
    expect(fromNew.currentModeId).toBe("auto");
    // Bentuk 2: respons set_config_option — hanya configOptions (sumber currentValue).
    peer.applyConfigOption("model", QWEN_FLASH_MODEL);
    const fromSet = parseQwenConfig({ configOptions: peer.configOptions() }, fromNew);
    expect(fromSet.currentModelId).toBe(QWEN_FLASH_MODEL);
    expect(fromSet.currentModeId).toBe("auto");
    // Bentuk 3: session/load — {modes, models} tanpa configOptions.
    const fromLoad = parseQwenConfig(peer.loadResult(), {
      modelIds: [],
      currentModelId: null,
      currentModeId: null,
    });
    expect(fromLoad.currentModelId).toBe(QWEN_FLASH_MODEL);
    expect(fromLoad.modelIds).toContain(QWEN_MAX_MODEL);
    // Result tanpa info usable → previous dipertahankan.
    const unchanged = parseQwenConfig({}, fromLoad);
    expect(unchanged).toEqual(fromLoad);
  });
});

describe("qwen runtime: stream tool (pola Q0)", () => {
  it("survives tool_call_update without status and announces the tool once input exists", async () => {
    const absPath = `${process.cwd()}\\README.md`;
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        // Q0: tool_call awal pending dengan rawInput kosong (hanya _meta.toolName).
        p.update(sid, {
          sessionUpdate: "tool_call",
          toolCallId: "call_f23a",
          status: "pending",
          title: "ReadFile",
          content: [],
          locations: [],
          kind: "read",
          rawInput: {},
          _meta: { toolName: "read_file", provenance: "builtin", phase: "preparing" },
        });
        // Q0: update TANPA status — hanya _meta.toolLifecycle; tidak boleh menggerakkan apa pun.
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_f23a",
          _meta: {
            toolLifecycle: {
              v: 1,
              kind: "tool",
              callId: "call_f23a",
              toolName: "read_file",
              phase: "started",
              executionStatus: "running",
            },
          },
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_f23a",
          status: "in_progress",
          title: "ReadFile: README.md",
          locations: [{ path: absPath, line: null }],
          kind: "read",
          rawInput: { file_path: absPath },
          _meta: { toolName: "read_file", provenance: "builtin", titleIsMachine: true },
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_f23a",
          _meta: {
            toolLifecycle: { v: 1, phase: "ended", outcome: "success", executionStatus: "success" },
          },
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_f23a",
          status: "completed",
          content: [{ type: "content", content: { type: "text", text: "# Workspace uji" } }],
          _meta: { toolName: "read_file", durationMs: 9 },
          rawOutput: "",
        });
        p.update(sid, text(sid, "done"));
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("read it", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    // Mapping sementara Q7: semua tool → baris generik dengan nama dari `_meta.toolName`
    // (pemetaan ke tool Fungu = Q8). Update tanpa status tidak membuat baris kedua.
    const scheduled = ofType(events, SessionEventType.ToolCallScheduled);
    expect(scheduled).toHaveLength(1);
    expect(payload(scheduled[0]!).toolName).toBe("read_file");
    expect(payload(scheduled[0]!).input.file_path).toBe(absPath);
    expect(payload(ofType(events, SessionEventType.ToolCallStarted)[0]!).readOnly).toBe(true);
    const result = payload(ofType(events, SessionEventType.ToolCallResult)[0]!);
    expect(result.result).toMatchObject({ success: true, content: "# Workspace uji" });
    expect(payload(events.at(-1)!).toolCallCount).toBe(1);
    expect(payload(events.at(-1)!).resultType).toBe("success");
    await session.close();
  });
});

describe("qwen runtime: galat (kode, bukan teks)", () => {
  it("maps -32000 on session/new to fungu.qwen.authRequired without retry", async () => {
    const peer = standardQwenPeer({
      "session/new": (p, m) =>
        p.fail(m, -32000, "Authentication required: Use /auth to sign in or configure a model first."),
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    const error = payload(ofType(events, SessionEventType.TurnError)[0]!).error;
    expect(error.code).toBe("fungu.qwen.authRequired");
    expect(error.retryable).toBe(false);
    expect(payload(events.at(-1)!).resultType).toBe("error_during_execution");
    await session.close();
  });

  it("reports qwen not installed without retry", async () => {
    const events: SessionEvent[] = [];
    const session = new AcpEngineSession(qwenDescriptor, {
      sessionId,
      workingDirectory: process.cwd(),
      start: async () => {
        throw new QwenNotInstalledError();
      },
      traceContext,
      appendEvent: async (event) => {
        events.push(event);
      },
      readProjection: async () => ({}) as never,
      logger,
    });
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    const error = payload(ofType(events, SessionEventType.TurnError)[0]!).error;
    expect(error.code).toBe("fungu.qwen.notInstalled");
    expect(error.retryable).toBe(false);
    await session.close();
  });

  it("falls back to a fresh session when session/load answers -32002 (session lost)", async () => {
    const peer = standardQwenPeer({
      "session/load": (p, m) => p.fail(m, -32002, "Session not found: qwen-ses-gone"),
      "session/prompt": answering(["fresh"]),
    });
    const { session, events, ids } = createSession(peer, { resume: "qwen-ses-gone" });
    const receipt = session.admitPrompt("again", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).toContain("session/new");
    expect(session.resumeFailed).toBe(true);
    expect(ids).toEqual(["qwen-ses-fake1"]);
    expect(payload(events.at(-1)!).resultType).toBe("success");
    await session.close();
  });

  it("does NOT treat other session/load errors as session lost (narrow -32002 classification)", async () => {
    const peer = standardQwenPeer({
      "session/load": (p, m) => p.fail(m, -32603, "Internal error"),
      "session/prompt": answering(["never"]),
    });
    const { session, events } = createSession(peer, { resume: "qwen-ses-old" });
    const receipt = session.admitPrompt("again", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).not.toContain("session/new");
    expect(peer.methods()).not.toContain("session/prompt");
    expect(session.resumeFailed).toBe(false);
    expect(payload(ofType(events, SessionEventType.TurnError)[0]!).error.code).toBe(
      "fungu.qwen.error",
    );
    await session.close();
  });
});

describe("qwen runtime: id sesi engine tersimpan", () => {
  it("stores the qwen session id as fungu:qwen-cli-session-id and reuses it on a new controller", async () => {
    const memory = memoryStore();
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    const first = createController(peer, { sessionStore: memory.store });
    const firstTurn = await first.controller.admit("satu", selection, undefined, { traceContext });
    if (firstTurn.kind === "started") await firstTurn.completion;
    await until(
      () => memory.entries.some((entry) => entry.type === "fungu:qwen-cli-session-id"),
      "stored qwen session id",
    );
    expect(
      memory.entries.find((entry) => entry.type === "fungu:qwen-cli-session-id")!.data
        .qwenSessionId,
    ).toBe("qwen-ses-fake1");
    await first.controller.close();

    const second = createController(peer, { sessionStore: memory.store });
    const secondTurn = await second.controller.admit("dua", selection, undefined, { traceContext });
    if (secondTurn.kind === "started") await secondTurn.completion;
    const load = peer.received.filter((m) => m.method === "session/load");
    expect(load).toHaveLength(1);
    expect(load[0]!.params).toMatchObject({ sessionId: "qwen-ses-fake1", cwd: process.cwd() });
    expect(peer.methods().filter((m) => m === "session/new")).toHaveLength(1);
    await second.controller.close();
  });
});

describe("qwen runtime: judul sesi", () => {
  const infoTitle = (title: string) => ({ sessionUpdate: "session_info_update", title });

  it("forwards the first session_info_update title once per Fungu session", async () => {
    const persisted: string[] = [];
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, infoTitle("Rencana fitur makan online"));
        p.update(sid, infoTitle("Judul kedua"));
        p.update(sid, text(sid, "ok"));
        p.reply(m, promptResult());
      },
    });
    const { controller } = createController(peer, {
      persistTitle: async (title) => {
        persisted.push(title);
      },
    });
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;
    await controller.close();
    expect(persisted).toEqual(["Rencana fitur makan online"]);
  });

  it("never writes a title itself when session_info_update is absent (Q0: not observed)", async () => {
    // Fallback judul dari prompt pertama (titleSource `first_input`) adalah jalur core yang
    // sudah ada; engine hanya tidak boleh menulis judul apa pun bila update tidak pernah tiba.
    const persisted: string[] = [];
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    const { controller, events } = createController(peer, {
      persistTitle: async (title) => {
        persisted.push(title);
      },
    });
    const first = await controller.admit("prompt pertama user", selection, undefined, {
      traceContext,
    });
    if (first.kind === "started") await first.completion;
    await controller.close();
    expect(persisted).toEqual([]);
    expect(payload(events.at(-1)!).resultType).toBe("success");
  });

  it("drops the title replayed by session/load", async () => {
    const titles: string[] = [];
    const peer = standardQwenPeer({
      "session/load": (p, m) => {
        const sid = String(m.params?.sessionId);
        p.update(sid, infoTitle("Judul lama dari replay"));
        replayQwenHistory(p, sid);
        p.reply(m, p.loadResult());
      },
      "session/prompt": answering(["baru"]),
    });
    const session = new AcpEngineSession(qwenDescriptor, {
      sessionId,
      workingDirectory: process.cwd(),
      resumeSessionId: "qwen-ses-old",
      start: peer.start,
      traceContext,
      appendEvent: async () => undefined,
      readProjection: async () => ({}) as never,
      logger,
      onSessionTitle: (title) => titles.push(title),
    });
    const receipt = session.admitPrompt("lagi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    expect(peer.methods()).toContain("session/load");
    expect(titles).toEqual([]);
    await session.close();
  });
});
