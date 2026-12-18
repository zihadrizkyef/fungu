// Fungu: Qwen Code CLI sebagai mesin luar ACP (docs/fungu/qwen-cli.md, Q7). `qwen --acp` dimock
// oleh peer ACP tiruan (qwen-acp-fake-peer.ts) dengan bentuk pesan nyata probe Q0; tidak ada
// proses nyata. Cakupan Q7: prompt → teks stream → TurnComplete, mode eksplisit setelah
// `session/new` (default binary `auto` tidak boleh diandalkan), ganti model lewat
// `session/set_config_option`, `tool_call_update` tanpa `status` aman, sesi hilang `-32002`,
// auth `-32000` → needsLogin, parser config bentuk Qwen (`session/load` = `{modes, models}`),
// replay load ditelan, dan judul: diteruskan bila `session_info_update` tiba, tidak pernah
// ditulis engine bila absen (fallback judul dari prompt pertama tetap milik core).
// Cakupan Q8: pemetaan tool final `_meta.toolName` → tool Fungu per baris tabel Q8
// (qwenTools.ts), fallback `kind`, baris generik/MCP, dan `_meta.subagentProgress` tidak
// pernah menjadi tool baru.
// Cakupan Q9: tabel jawaban izin (izinkan sekali → `proceed_once`, izinkan selalu → opsi
// allow_always PERTAMA yang benar-benar dikirim, tolak → `cancel`, keluar plan setuju →
// `proceed_once` bukan `restore_previous`, keluar plan tolak/masukan → `cancel`), optionId
// yang tidak ditawarkan tidak pernah dikirim, dan pemetaan mode final Fungu → Qwen
// (termasuk guarded → `auto` dan mode tanpa padanan → `default`).
// Cakupan Q10: resume + catch-up + label agen — replay `session/load` bentuk Q0 penuh
// (12 update termasuk `user_message_chunk`, `tool_call` gabungan, `_meta.qwenTranscript`)
// ditelan tanpa satu pun baris transkrip, request izin saat replay dijawab `cancelled`
// tanpa kartu, sesi hilang `-32002` → `session/new` + catch-up seluruh riwayat berlabel
// benar per engine (`Assistant (Qwen)` / `Assistant (Claude)` lewat registry), dan giliran
// Qwen tersimpan dengan `info.agent = qwen-cli`.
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
import { QWEN_PERMISSION_OPTION_FALLBACKS } from "@zcode/shared/qwen-cli";
import { QwenNotInstalledError } from "@zcode/shared/qwen-cli/node";
import { AcpEngineSession, createAcpController } from "../src/acp-engine/index.js";
import { claudeExternalEngine } from "../src/claude-cli-runtime/engine.js";
import {
  externalEngineLabelForAgent,
  registerExternalEngine,
} from "../src/external-engine/index.js";
import { qwenExternalEngine } from "../src/qwen-cli-runtime/engine.js";
import { parseQwenConfig, qwenDescriptor } from "../src/qwen-cli-runtime/index.js";
import { resolveQwenInteraction } from "../src/qwen-cli-runtime/interactionBridge.js";
import {
  QWEN_AVAILABLE_MODELS,
  QWEN_EDIT_PERMISSION_OPTIONS,
  QWEN_FLASH_MODEL,
  QWEN_MAX_MODEL,
  QWEN_PERMISSION_OPTIONS,
  QWEN_PLAN_PERMISSION_OPTIONS,
  QWEN_QUESTION_PERMISSION_OPTIONS,
  REPLAYED_ANSWER,
  REPLAYED_QUESTION,
  REPLAYED_THOUGHT,
  REPLAYED_TOOL_TITLE,
  replayQwenHistory,
  standardQwenPeer,
  type QwenFakePeer,
  type RpcMessage,
} from "./qwen-acp-fake-peer.js";

// Label catch-up dibaca dari registry engine (produksi mendaftarkannya di app/create-app.ts).
// Registrasi idempotent untuk objek yang sama; hanya tes catch-up/label Q10 yang membacanya.
registerExternalEngine(qwenExternalEngine);
registerExternalEngine(claudeExternalEngine);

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

/** In-memory store minimal: entri id sesi engine + riwayat tetap + rekaman tulis (pola tes opencode). */
function memoryStore(history: readonly MessageWithParts[] = []) {
  type Entry = { id: string; sessionID: SessionId; type: string; data: Record<string, unknown> };
  const entries: Entry[] = [];
  const savedMessages: Array<Record<string, unknown>> = [];
  const savedParts: Array<Record<string, unknown>> = [];
  const store = {
    messages: async () => [...history],
    saveMessage: async (message: Record<string, unknown>) => {
      savedMessages.push(message);
    },
    savePart: async (part: Record<string, unknown>) => {
      savedParts.push(part);
    },
    saveSessionEntry: async (entry: Entry) => {
      const index = entries.findIndex((item) => item.id === entry.id);
      if (index >= 0) entries[index] = entry;
      else entries.push(entry);
    },
    sessionEntries: async ({ type }: { type?: string }) =>
      entries.filter((entry) => !type || entry.type === type),
  } as unknown as SessionStorePort;
  return { store, entries, savedMessages, savedParts };
}

let messageSeq = 0;
/** Satu pesan transkrip tersimpan; `agent` = siapa yang menulis (catch-up dan label membacanya). */
function storedMessage(
  agent: string,
  role: "user" | "assistant",
  text: string,
  created = ++messageSeq,
): MessageWithParts {
  const id = `msg_store_${messageSeq}`;
  return {
    info: {
      id,
      sessionID: sessionId,
      role,
      time: { created },
      agent,
      semantics: {
        origin: role === "user" ? "real_user" : "agent_runtime",
        kind: role === "user" ? "user_prompt" : "assistant_response",
        uiVisibility: "visible",
        providerVisibility: "visible",
        transcriptVisibility: "visible",
      },
    },
    parts: [{ id: `prt_store_${messageSeq}`, sessionID: sessionId, messageID: id, type: "text", text }],
  } as unknown as MessageWithParts;
}

/** Teks prompt yang diterima peer (blok catch-up dan input berbagi text block pertama). */
const promptTextOf = (message: RpcMessage): string =>
  (message.params?.prompt as Array<{ text?: string }> | undefined)?.[0]?.text ?? "";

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

    // Pemetaan final Q8: `read_file` → baris `Read` Fungu (tabel Q8). Update tanpa status
    // tidak membuat baris kedua.
    const scheduled = ofType(events, SessionEventType.ToolCallScheduled);
    expect(scheduled).toHaveLength(1);
    expect(payload(scheduled[0]!).toolName).toBe("Read");
    expect(payload(scheduled[0]!).input.file_path).toBe(absPath);
    expect(payload(ofType(events, SessionEventType.ToolCallStarted)[0]!).readOnly).toBe(true);
    const result = payload(ofType(events, SessionEventType.ToolCallResult)[0]!);
    expect(result.result).toMatchObject({ success: true, content: "# Workspace uji" });
    expect(payload(events.at(-1)!).toolCallCount).toBe(1);
    expect(payload(events.at(-1)!).resultType).toBe("success");
    await session.close();
  });
});

describe("qwen runtime: pemetaan tool Q8 (tabel `_meta.toolName` → tool Fungu)", () => {
  interface MappingCase {
    toolName: string;
    kind: string;
    title: string;
    rawInput: Record<string, unknown>;
    tool: string;
    input: Record<string, unknown>;
    readOnly: boolean;
  }

  // Satu kasus per baris tabel Q8 (docs/fungu/qwen-cli-tasks.md). `rawInput` sengaja memuat
  // kunci di luar daftar pemetaan (pages/directory/ignore/format/extra) untuk membuktikan
  // kunci itu tidak bocor ke baris Fungu; `input` = hasil transformasi final.
  const CASES: MappingCase[] = [
    {
      toolName: "read_file",
      kind: "read",
      title: "ReadFile: README.md",
      rawInput: { file_path: "C:\\w\\README.md", offset: 3, limit: 20, pages: "1-2" },
      tool: "Read",
      input: { file_path: "C:\\w\\README.md", offset: 3, limit: 20 },
      readOnly: true,
    },
    {
      toolName: "write_file",
      kind: "edit",
      title: "WriteFile: b.md",
      rawInput: { file_path: "C:\\w\\b.md", content: "isi", extra: 1 },
      tool: "Write",
      input: { file_path: "C:\\w\\b.md", content: "isi" },
      readOnly: false,
    },
    {
      toolName: "edit",
      kind: "edit",
      title: "Edit: c.md",
      rawInput: { file_path: "C:\\w\\c.md", old_string: "a", new_string: "b", replace_all: true },
      tool: "Edit",
      input: { file_path: "C:\\w\\c.md", old_string: "a", new_string: "b", replace_all: true },
      readOnly: false,
    },
    {
      toolName: "run_shell_command",
      kind: "execute",
      title: "Shell: dir",
      rawInput: {
        command: "dir",
        description: "d",
        timeout: 5000,
        is_background: true,
        directory: "C:\\other",
      },
      tool: "Bash",
      input: { command: "dir", description: "d", timeout: 5000, run_in_background: true },
      readOnly: false,
    },
    {
      toolName: "glob",
      kind: "search",
      title: "Glob: **/*.ts",
      rawInput: { pattern: "**/*.ts", path: "C:\\w" },
      tool: "Glob",
      input: { pattern: "**/*.ts", path: "C:\\w" },
      readOnly: true,
    },
    {
      toolName: "grep_search",
      kind: "search",
      title: "SearchText: x",
      rawInput: { pattern: "x", path: "C:\\w", glob: "*.ts", limit: 10 },
      tool: "Grep",
      input: { pattern: "x", path: "C:\\w", glob: "*.ts", head_limit: 10 },
      readOnly: true,
    },
    {
      toolName: "list_directory",
      kind: "search",
      title: "ListDirectory: C:\\w",
      rawInput: { path: "C:\\w", ignore: ["node_modules"] },
      tool: "LS",
      input: { path: "C:\\w" },
      readOnly: true,
    },
    {
      toolName: "web_fetch",
      kind: "fetch",
      title: "WebFetch: example.com",
      rawInput: { url: "https://example.com", prompt: "ringkas", format: "auto" },
      tool: "WebFetch",
      input: { url: "https://example.com", prompt: "ringkas" },
      readOnly: true,
    },
    {
      toolName: "web_search",
      kind: "search",
      title: "WebSearch: cuaca",
      rawInput: { query: "cuaca" },
      tool: "WebSearch",
      input: { query: "cuaca" },
      readOnly: true,
    },
    {
      toolName: "todo_write",
      kind: "other",
      title: "TodoWrite",
      // Bentuk item todo qwen (content/status/priority) sudah dibaca adapter plan Fungu apa adanya.
      rawInput: { todos: [{ id: 1, content: "langkah", status: "pending", priority: "high" }] },
      tool: "TodoWrite",
      input: { todos: [{ id: 1, content: "langkah", status: "pending", priority: "high" }] },
      readOnly: true,
    },
    {
      toolName: "agent",
      kind: "other",
      title: "Agent: riset",
      rawInput: { description: "d", prompt: "p", subagent_type: "general-purpose", model: "m" },
      tool: "Agent",
      input: { description: "d", prompt: "p", subagent_type: "general-purpose", model: "m" },
      readOnly: true,
    },
    {
      toolName: "skill",
      kind: "other",
      title: "Skill: pdf",
      rawInput: { skill: "pdf", args: "a" },
      tool: "Skill",
      input: { skill: "pdf", args: "a" },
      readOnly: true,
    },
    {
      toolName: "exit_plan_mode",
      kind: "other",
      title: "ExitPlanMode",
      rawInput: { plan: "langkah 1" },
      tool: "ExitPlanMode",
      input: { plan: "langkah 1" },
      readOnly: true,
    },
  ];

  /** Siklus hidup tool lengkap pola Q0: pending (rawInput kosong) → in_progress → completed. */
  function emitToolLifecycle(
    p: QwenFakePeer,
    sid: string,
    id: string,
    opts: { toolName?: string; kind: string; title: string; rawInput: Record<string, unknown>; meta?: Record<string, unknown> },
  ): void {
    const meta: Record<string, unknown> = { provenance: "builtin", ...(opts.meta ?? {}) };
    if (opts.toolName !== undefined) meta.toolName = opts.toolName;
    p.update(sid, {
      sessionUpdate: "tool_call",
      toolCallId: id,
      status: "pending",
      title: opts.title.split(":")[0]!,
      content: [],
      locations: [],
      kind: opts.kind,
      rawInput: {},
      _meta: { ...meta, phase: "preparing" },
    });
    p.update(sid, {
      sessionUpdate: "tool_call_update",
      toolCallId: id,
      status: "in_progress",
      title: opts.title,
      kind: opts.kind,
      rawInput: opts.rawInput,
      _meta: meta,
    });
    p.update(sid, {
      sessionUpdate: "tool_call_update",
      toolCallId: id,
      status: "completed",
      content: [{ type: "content", content: { type: "text", text: "ok" } }],
      _meta: meta,
      rawOutput: "",
    });
  }

  it("maps every Q8 table row onto its Fungu tool, transformed input, and readOnly", async () => {
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        CASES.forEach((c, index) => {
          emitToolLifecycle(p, sid, `call_q8_${index}`, {
            toolName: c.toolName,
            kind: c.kind,
            title: c.title,
            rawInput: c.rawInput,
          });
        });
        p.update(sid, text(sid, "done"));
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("use every tool", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    const scheduled = ofType(events, SessionEventType.ToolCallScheduled).map(payload);
    expect(scheduled.map((s) => s.toolName)).toEqual(CASES.map((c) => c.tool));
    scheduled.forEach((s, index) => expect(s.input).toEqual(CASES[index]!.input));
    const started = ofType(events, SessionEventType.ToolCallStarted).map(payload);
    expect(started.map((s) => s.readOnly)).toEqual(CASES.map((c) => c.readOnly));
    expect(ofType(events, SessionEventType.ToolCallResult)).toHaveLength(CASES.length);
    expect(payload(events.at(-1)!).toolCallCount).toBe(CASES.length);
    await session.close();
  });

  it("falls back to `kind` when `_meta.toolName` is absent", async () => {
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        emitToolLifecycle(p, sid, "call_k1", {
          kind: "execute",
          title: "Shell: dir",
          rawInput: { command: "dir" },
        });
        emitToolLifecycle(p, sid, "call_k2", {
          kind: "read",
          title: "ReadFile: x.md",
          rawInput: { file_path: "C:\\w\\x.md" },
        });
        p.update(sid, text(sid, "done"));
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("fallback", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    const scheduled = ofType(events, SessionEventType.ToolCallScheduled).map(payload);
    expect(scheduled.map((s) => s.toolName)).toEqual(["Bash", "Read"]);
    // Fallback kind tidak tahu bentuk input pasti per tool — rawInput diteruskan apa adanya.
    expect(scheduled[0]!.input).toEqual({ command: "dir" });
    expect(scheduled[1]!.input).toEqual({ file_path: "C:\\w\\x.md" });
    const started = ofType(events, SessionEventType.ToolCallStarted).map(payload);
    expect(started.map((s) => s.readOnly)).toEqual([false, true]);
    await session.close();
  });

  it("renders MCP and unknown tools as a generic row named after the ACP title", async () => {
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        emitToolLifecycle(p, sid, "call_mcp", {
          toolName: "mcp__notes__add_note",
          kind: "other",
          title: "AddNote: simpan catatan",
          rawInput: { text: "catatan", tag: 2 },
          meta: { provenance: "mcp" },
        });
        emitToolLifecycle(p, sid, "call_unknown", {
          toolName: "save_memory",
          kind: "other",
          title: "SaveMemory",
          rawInput: { memory: "x" },
        });
        p.update(sid, text(sid, "done"));
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("mcp", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    const scheduled = ofType(events, SessionEventType.ToolCallScheduled).map(payload);
    // Baris generik: nama dari `title` ACP, rawInput apa adanya, readOnly selalu false.
    expect(scheduled.map((s) => s.toolName)).toEqual(["AddNote: simpan catatan", "SaveMemory"]);
    expect(scheduled[0]!.input).toEqual({ text: "catatan", tag: 2 });
    expect(scheduled[1]!.input).toEqual({ memory: "x" });
    const started = ofType(events, SessionEventType.ToolCallStarted).map(payload);
    expect(started.map((s) => s.readOnly)).toEqual([false, false]);
    await session.close();
  });

  it("never turns subagentProgress updates into a tool or an identity change on the Agent card", async () => {
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        const id = "call_agent";
        p.update(sid, {
          sessionUpdate: "tool_call",
          toolCallId: id,
          status: "pending",
          title: "Agent",
          content: [],
          locations: [],
          kind: "other",
          rawInput: {},
          _meta: { toolName: "agent", provenance: "builtin", phase: "preparing" },
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: id,
          status: "in_progress",
          title: "Agent: riset",
          kind: "other",
          rawInput: { description: "d", prompt: "p", subagent_type: "general-purpose" },
          _meta: { toolName: "agent", provenance: "builtin" },
        });
        // Q0: progres anak menumpang toolCallId induk dengan `_meta.subagentProgress:true`;
        // title/rawInput/kind/toolName milik tool anak tidak boleh menimpa kartu Agent induk.
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: id,
          title: "ReadFile: child.md",
          kind: "read",
          rawInput: { file_path: "C:\\w\\child.md" },
          _meta: {
            toolName: "read_file",
            provenance: "subagent",
            subagentProgress: true,
            subagentType: "general-purpose",
          },
        });
        p.update(sid, {
          sessionUpdate: "tool_call_update",
          toolCallId: id,
          status: "completed",
          content: [{ type: "content", content: { type: "text", text: "hasil anak" } }],
          _meta: { toolName: "agent", provenance: "builtin" },
          rawOutput: "",
        });
        p.update(sid, text(sid, "done"));
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("delegate", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    const scheduled = ofType(events, SessionEventType.ToolCallScheduled).map(payload);
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]!.toolName).toBe("Agent");
    expect(scheduled[0]!.input).toEqual({
      description: "d",
      prompt: "p",
      subagent_type: "general-purpose",
    });
    expect(payload(ofType(events, SessionEventType.ToolCallStarted)[0]!).readOnly).toBe(true);
    const result = payload(ofType(events, SessionEventType.ToolCallResult)[0]!);
    expect(result.result).toMatchObject({ success: true, content: "hasil anak" });
    expect(payload(events.at(-1)!).toolCallCount).toBe(1);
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

describe("qwen runtime: izin + mode final (Q9)", () => {
  /**
   * Agen qwen tiruan yang meminta izin satu tool call lewat `session/request_permission`
   * (request agen→klien, bentuk nyata Q0) dan merekam jawaban klien di `outcomes`.
   */
  function permissionAgent(
    outcomes: RpcMessage[],
    opts: {
      toolName: string;
      kind: string;
      title: string;
      rawInput: Record<string, unknown>;
      options: ReadonlyArray<Record<string, unknown>>;
    },
  ) {
    return async (p: QwenFakePeer, m: RpcMessage) => {
      const sid = String(m.params?.sessionId);
      const answer = await p.ask("session/request_permission", {
        sessionId: sid,
        options: [...opts.options],
        toolCall: {
          toolCallId: "call_p1",
          status: "pending",
          title: opts.title,
          kind: opts.kind,
          rawInput: opts.rawInput,
          _meta: { toolName: opts.toolName },
        },
      });
      outcomes.push(answer);
      const outcome = (answer.result as { outcome?: { outcome?: string; optionId?: string } })
        ?.outcome;
      const allowed = outcome?.outcome === "selected" && outcome.optionId !== "cancel";
      p.reply(m, promptResult(allowed ? "end_turn" : "cancelled"));
    };
  }

  const optionIdOf = (outcomes: RpcMessage[]): string => {
    const outcome = (outcomes[0]!.result as { outcome: { outcome: string; optionId?: string } })
      .outcome;
    expect(outcome.outcome).toBe("selected");
    return outcome.optionId!;
  };

  const execAgent = (outcomes: RpcMessage[]) =>
    permissionAgent(outcomes, {
      toolName: "run_shell_command",
      kind: "execute",
      title: "dir (Menjalankan perintah dir di direktori kerja)",
      rawInput: { command: "dir" },
      options: QWEN_PERMISSION_OPTIONS,
    });

  const editAgent = (outcomes: RpcMessage[]) =>
    permissionAgent(outcomes, {
      toolName: "edit",
      kind: "edit",
      title: "Edit: c.md",
      rawInput: { file_path: "C:\\w\\c.md", old_string: "a", new_string: "b" },
      options: QWEN_EDIT_PERMISSION_OPTIONS,
    });

  const planAgent = (outcomes: RpcMessage[]) =>
    permissionAgent(outcomes, {
      toolName: "exit_plan_mode",
      kind: "other",
      title: "ExitPlanMode",
      rawInput: { plan: "langkah 1" },
      options: QWEN_PLAN_PERMISSION_OPTIONS,
    });

  /** Isi `content` nyata kartu plan_approval v4 (`buildElicitationResponseContent`). */
  const planContent = (value: string) => ({
    answers: { "Review this implementation plan.": value },
    answer_0: value,
    answer: value,
  });

  it("allow once: card qwen: prefix, answered with proceed_once from the real exec options", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": execAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("run dir", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    const requested = payload(ofType(events, SessionEventType.PermissionRequested)[0]!);
    expect(requested.requestId).toBe("qwen:tool_call_p1");
    expect(requested.toolName).toBe("Bash");

    expect(resolveQwenInteraction("qwen:tool_call_p1", { optionId: "allow" })).toBe(true);
    if (receipt.kind === "started") await receipt.completion;

    expect(optionIdOf(outcomes)).toBe("proceed_once");
    expect(ofType(events, SessionEventType.PermissionResolved)).toHaveLength(1);
    expect(payload(events.at(-1)!).resultType).toBe("success");
    await session.close();
  });

  it("allow always (exec): first allow_always actually offered, never the unoffered fallback literal", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": execAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("run dir", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    resolveQwenInteraction("qwen:tool_call_p1", { optionId: "allowAlways" });
    if (receipt.kind === "started") await receipt.completion;

    const chosen = optionIdOf(outcomes);
    // "Izinkan selalu" = opsi allow_always PERTAMA yang dikirim (exec: project, bukan user).
    expect(chosen).toBe("proceed_always_project");
    // Invariant Q0: optionId yang tidak ditawarkan membuat Qwen melempar galat. Fallback
    // literal `proceed_always` tidak ada di opsi exec — tidak boleh pernah terkirim.
    expect(chosen).not.toBe(QWEN_PERMISSION_OPTION_FALLBACKS.allowAlways);
    expect(QWEN_PERMISSION_OPTIONS.map((option) => option.optionId)).toContain(chosen);
    await session.close();
  });

  it("allow always (edit): picks proceed_always from the edit options", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": editAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("edit it", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    expect(payload(ofType(events, SessionEventType.PermissionRequested)[0]!).toolName).toBe("Edit");
    resolveQwenInteraction("qwen:tool_call_p1", { optionId: "allowAlways" });
    if (receipt.kind === "started") await receipt.completion;
    expect(optionIdOf(outcomes)).toBe("proceed_always");
    await session.close();
  });

  it("deny: cancel option, PermissionDenied carries the reason, turn ends cancelled", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": execAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("run dir", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    resolveQwenInteraction("qwen:tool_call_p1", { optionId: "deny", freeText: "jangan dijalankan" });
    if (receipt.kind === "started") await receipt.completion;

    expect(optionIdOf(outcomes)).toBe("cancel");
    expect(payload(ofType(events, SessionEventType.PermissionDenied)[0]!).reason).toBe(
      "jangan dijalankan",
    );
    expect(payload(events.at(-1)!).resultType).toBe("cancelled");
    expect(ofType(events, SessionEventType.TurnError)).toHaveLength(0);
    await session.close();
  });

  it("exit plan, approve: proceed_once — never restore_previous (Fungu owns the mode)", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": planAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("plan it", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    // Kartu izin ExitPlanMode diproyeksikan v4 sebagai persetujuan plan.
    expect(payload(ofType(events, SessionEventType.PermissionRequested)[0]!).toolName).toBe(
      "ExitPlanMode",
    );
    resolveQwenInteraction("qwen:tool_call_p1", { action: "accept", content: planContent("approve") });
    if (receipt.kind === "started") await receipt.completion;

    const chosen = optionIdOf(outcomes);
    // Perangkap: `restore_previous` adalah allow_once PERTAMA di opsi keluar-plan; pilih-by-kind
    // generik akan mengambilnya. Q9: setujui = `proceed_once` (edit tetap minta izin).
    expect(chosen).toBe("proceed_once");
    expect(chosen).not.toBe("restore_previous");
    expect(QWEN_PLAN_PERMISSION_OPTIONS.map((option) => option.optionId)).toContain(chosen);
    await session.close();
  });

  it("exit plan, decline: cancel (keep planning), turn ends cancelled", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": planAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("plan it", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    resolveQwenInteraction("qwen:tool_call_p1", { action: "decline" });
    if (receipt.kind === "started") await receipt.completion;
    expect(optionIdOf(outcomes)).toBe("cancel");
    expect(payload(events.at(-1)!).resultType).toBe("cancelled");
    await session.close();
  });

  it("exit plan with feedback text: a deny with the feedback as reason, not an approval", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": planAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("plan it", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    // Kartu plan menjawab accept+content untuk "Approve" DAN untuk masukan teks bebas;
    // hanya nilai `approve` yang setuju (semantik plan_approval_feedback broker v3).
    resolveQwenInteraction("qwen:tool_call_p1", {
      action: "accept",
      content: planContent("ubah langkah 2"),
    });
    if (receipt.kind === "started") await receipt.completion;
    expect(optionIdOf(outcomes)).toBe("cancel");
    expect(payload(ofType(events, SessionEventType.PermissionDenied)[0]!).reason).toBe(
      "ubah langkah 2",
    );
    await session.close();
  });

  it("auto-edit policy auto-allows edits without a dialog (answered proceed_once)", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": editAgent(outcomes) });
    const { session, events } = createSession(peer);
    session.setPolicy(qwenDescriptor.policyFromSessionMode("acceptEdits"));
    const receipt = session.admitPrompt("edit it", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    expect(ofType(events, SessionEventType.PermissionRequested)).toHaveLength(0);
    expect(ofType(events, SessionEventType.PermissionResolved)).toHaveLength(1);
    expect(optionIdOf(outcomes)).toBe("proceed_once");
    await session.close();
  });

  it("locks the final Fungu → Qwen mode mapping; unmatched modes fall back to default", () => {
    const mode = (value: string | undefined) =>
      qwenDescriptor.policyFromSessionMode(value).agentMode;
    // Tanya biasa → `default` (bukan `auto` bawaan binary); mode tanpa padanan → `default`.
    expect(mode("default")).toBe("default");
    expect(mode("build")).toBe("default");
    expect(mode(undefined)).toBe("default");
    expect(mode("mode-tanpa-padanan")).toBe("default");
    // Plan → `plan`.
    expect(mode("plan")).toBe("plan");
    expect(mode("read-only")).toBe("plan");
    // Terima edit otomatis → `auto-edit`.
    expect(mode("acceptEdits")).toBe("auto-edit");
    expect(mode("auto-edit")).toBe("auto-edit");
    // Keputusan final Q9: guarded/Autonomous → classifier `auto` Qwen (aksi aman lolos, aksi
    // berisiko tetap tanya) — opencode memetakan guarded ke auto-allow klien HANYA karena
    // tidak punya classifier; Qwen punya, seperti Claude `auto`.
    expect(mode("guarded")).toBe("auto");
    expect(mode("auto")).toBe("auto");
    // Izinkan semua → `yolo`.
    expect(mode("dontAsk")).toBe("yolo");
    expect(mode("yolo")).toBe("yolo");
    expect(mode("bypassPermissions")).toBe("yolo");
    // autoAllow klien: guarded mengandalkan classifier engine, bukan auto-allow klien.
    expect(qwenDescriptor.policyFromSessionMode("guarded")).toEqual({
      agentMode: "auto",
      autoAllow: "none",
    });
    expect(qwenDescriptor.policyFromSessionMode("acceptEdits")).toEqual({
      agentMode: "auto-edit",
      autoAllow: "edits",
    });
    expect(qwenDescriptor.policyFromSessionMode("yolo")).toEqual({
      agentMode: "yolo",
      autoAllow: "all",
    });
  });

  it("sends the mapped mode via set_config_option before the prompt (guarded → auto)", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    // Mode awal `default` supaya switch ke `auto` benar-benar terkirim (bukan kebetulan sama
    // dengan default binary).
    peer.currentModeId = "default";
    const { session } = createSession(peer);
    session.setPolicy(qwenDescriptor.policyFromSessionMode("guarded"));
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    const modeCall = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "mode",
    );
    expect(modeCall?.params).toMatchObject({ configId: "mode", value: "auto" });
    expect(peer.methods().indexOf("session/set_config_option")).toBeLessThan(
      peer.methods().indexOf("session/prompt"),
    );
    await session.close();
  });

  // Temuan Q14 (app hidup): UI tidak mengirim `switchCollaborationMode` untuk Plan — flagnya
  // ikut submission (`intent.planEnabled`), jadi controller wajib membacanya supaya mode engine
  // benar-benar `plan` saat session Plan aktif (tanpa ini `exit_plan_mode` Qwen tidak terpicu).
  it("applies intent.planEnabled from admission as engine mode plan (controller level)", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    peer.currentModeId = "default";
    const { controller } = createController(peer);
    const receipt = await controller.admit("buat rencana dulu", selection, undefined, {
      traceContext,
      intent: { planEnabled: true },
    });
    if (receipt.kind === "started") await receipt.completion;
    const modeCall = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "mode",
    );
    expect(modeCall?.params).toMatchObject({ configId: "mode", value: "plan" });
    void controller.close();
  });
});

describe("qwen runtime: kartu pertanyaan ask_user_question (docs/fungu/qwen-cli.md §Izin)", () => {
  const QUESTION_1 = "Library tanggal mana yang dipakai?";
  const QUESTION_2 = "Fitur mana yang diaktifkan?";
  const questionInput = () => ({
    questions: [
      {
        question: QUESTION_1,
        header: "Library",
        options: [
          { label: "date-fns", description: "tree-shakeable" },
          { label: "dayjs", description: "ringan" },
        ],
      },
      {
        question: QUESTION_2,
        header: "Fitur",
        multiSelect: true,
        options: [
          { label: "A", description: "fitur A" },
          { label: "B", description: "fitur B" },
        ],
      },
    ],
  });

  /**
   * Agen qwen tiruan yang memanggil `ask_user_question`: bentuk nyata request_permission-nya
   * (qwen-code 0.29.x `acpAgent`): opsi hanya Submit/Cancel, `_meta.qwenInteractionKind`
   * `"user_question"` + `_meta.qwenQuestions`, `rawInput` = args tool (questions).
   */
  function questionAgent(outcomes: RpcMessage[]) {
    return async (p: QwenFakePeer, m: RpcMessage) => {
      const sid = String(m.params?.sessionId);
      const answer = await p.ask("session/request_permission", {
        sessionId: sid,
        options: [...QWEN_QUESTION_PERMISSION_OPTIONS],
        toolCall: {
          toolCallId: "call_q1",
          status: "pending",
          title: "Ask user 2 questions",
          kind: "think",
          rawInput: questionInput(),
          _meta: {
            toolName: "ask_user_question",
            qwenInteractionKind: "user_question",
            qwenQuestions: questionInput().questions,
          },
        },
      });
      outcomes.push(answer);
      const outcome = (answer.result as { outcome?: { outcome?: string; optionId?: string } })
        ?.outcome;
      const submitted = outcome?.outcome === "selected" && outcome.optionId === "proceed_once";
      p.reply(m, promptResult(submitted ? "end_turn" : "cancelled"));
    };
  }

  it("surfaces as an AskUserQuestion card with the questions, not a permission card", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": questionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("tanya dulu", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    const requested = payload(ofType(events, SessionEventType.PermissionRequested)[0]!);
    expect(requested.requestId).toBe("qwen:tool_call_q1");
    // Nama tool hasil mapTool → proyeksi v4 merender ElicitationDialog (kartu pertanyaan).
    expect(requested.toolName).toBe("AskUserQuestion");
    expect(requested.input.questions).toHaveLength(2);
    expect(requested.input.questions[0].question).toBe(QUESTION_1);
    expect(requested.reason).toBe(QUESTION_1);
    resolveQwenInteraction("qwen:tool_call_q1", { action: "decline" });
    if (receipt.kind === "started") await receipt.completion;
    await session.close();
  });

  it("accept: proceed_once plus top-level answers keyed by question index", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": questionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("tanya dulu", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    // Isi `content` nyata kartu v4 (`buildElicitationResponseContent`): answers berkunci teks
    // pertanyaan + field kompatibilitas; Qwen membacanya berkunci INDEKS ("0", "1", …).
    resolveQwenInteraction("qwen:tool_call_q1", {
      action: "accept",
      content: {
        answers: { [QUESTION_1]: "date-fns", [QUESTION_2]: "A, B" },
        answer_0: "date-fns",
      },
    });
    if (receipt.kind === "started") await receipt.completion;

    expect(outcomes[0]?.result).toEqual({
      outcome: { outcome: "selected", optionId: "proceed_once" },
      answers: { "0": "date-fns", "1": "A, B" },
    });
    expect(payload(events.at(-1)!).resultType).toBe("success");
    await session.close();
  });

  it("accept with an empty card still submits (answers {}) so Qwen continues on best judgment", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": questionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("tanya dulu", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    resolveQwenInteraction("qwen:tool_call_q1", { action: "accept", content: { answers: {} } });
    if (receipt.kind === "started") await receipt.completion;
    expect(outcomes[0]?.result).toEqual({
      outcome: { outcome: "selected", optionId: "proceed_once" },
      answers: {},
    });
    await session.close();
  });

  it("decline: cancel option, no answers field", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": questionAgent(outcomes) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("tanya dulu", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    resolveQwenInteraction("qwen:tool_call_q1", { action: "decline" });
    if (receipt.kind === "started") await receipt.completion;
    expect(outcomes[0]?.result).toEqual({
      outcome: { outcome: "selected", optionId: "cancel" },
    });
    expect(payload(events.at(-1)!).resultType).toBe("cancelled");
    await session.close();
  });

  it("never auto-allows: full access before the prompt and switching mid-card both keep the card", async () => {
    const outcomes: RpcMessage[] = [];
    const peer = standardQwenPeer({ "session/prompt": questionAgent(outcomes) });
    const { session, events } = createSession(peer);
    // Full access sejak awal (autoAllow "all"): izin tool biasa dijawab tanpa kartu, tapi
    // pertanyaan selalu kartu (aturan 2 spec kartu pertanyaan; canAutoApproveOnAllow=false Qwen).
    session.setPolicy(qwenDescriptor.policyFromSessionMode("dontAsk"));
    const receipt = session.admitPrompt("tanya dulu", { traceContext });
    await until(
      () => ofType(events, SessionEventType.PermissionRequested).length === 1,
      "PermissionRequested",
    );
    // Pindah ke full access saat kartu terbuka tidak menjawab atas nama user (aturan 4).
    session.setPolicy(qwenDescriptor.policyFromSessionMode("yolo"));
    expect(ofType(events, SessionEventType.PermissionResolved)).toHaveLength(0);
    resolveQwenInteraction("qwen:tool_call_q1", {
      action: "accept",
      content: { answers: { [QUESTION_1]: "dayjs" } },
    });
    if (receipt.kind === "started") await receipt.completion;
    expect(outcomes[0]?.result).toEqual({
      outcome: { outcome: "selected", optionId: "proceed_once" },
      answers: { "0": "dayjs" },
    });
    await session.close();
  });
});

describe("qwen runtime: resume + catch-up + label agen (Q10)", () => {
  it("swallows the full Q0 replay shape (12 updates) without a single transcript row", async () => {
    const peer = standardQwenPeer({
      "session/load": (p, m) => {
        const sid = String(m.params?.sessionId);
        // Bentuk nyata Q0: 12 update (termasuk user_message_chunk + tool_call gabungan dengan
        // `_meta.qwenTranscript`) tiba SEBELUM result `{modes, models}`.
        replayQwenHistory(p, sid);
        p.reply(m, p.loadResult());
      },
      "session/prompt": answering(["new answer"]),
    });
    const { session, events } = createSession(peer, { resume: "qwen-ses-old" });
    const receipt = session.admitPrompt("lanjutkan", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    // Tidak ada baris tool dari replay: `tool_call`/`tool_call_update` gabungan ditelan utuh.
    expect(ofType(events, SessionEventType.ToolCallScheduled)).toHaveLength(0);
    expect(ofType(events, SessionEventType.ToolCallStarted)).toHaveLength(0);
    expect(ofType(events, SessionEventType.ToolCallResult)).toHaveLength(0);
    // `user_message_chunk` replay tidak pernah membuka giliran/baris input kedua.
    expect(ofType(events, SessionEventType.TurnStarted)).toHaveLength(1);
    expect(payload(ofType(events, SessionEventType.TurnStarted)[0]!).input).toBe("lanjutkan");
    // Urutan event = persis giliran live tanpa replay (text_start, satu delta, text_end).
    expect(types(events)).toEqual([
      SessionEventType.TurnStarted,
      SessionEventType.ModelStreaming,
      SessionEventType.ModelStreaming,
      SessionEventType.ModelStreaming,
      SessionEventType.ModelComplete,
      SessionEventType.TurnComplete,
    ]);
    // Tidak ada teks replay yang bocor ke event mana pun (termasuk thought/tool title).
    const serialized = JSON.stringify(events.map(payload));
    expect(serialized).not.toContain(REPLAYED_QUESTION);
    expect(serialized).not.toContain(REPLAYED_ANSWER);
    expect(serialized).not.toContain(REPLAYED_THOUGHT);
    expect(serialized).not.toContain(REPLAYED_TOOL_TITLE);
    expect(payload(events.at(-1)!).response).toBe("new answer");
    expect(session.resumeFailed).toBe(false);
    await session.close();
  });

  it("answers a permission request that arrives during replay as cancelled, without a card", async () => {
    const answers: RpcMessage[] = [];
    const peer = standardQwenPeer({
      "session/load": async (p, m) => {
        const sid = String(m.params?.sessionId);
        replayQwenHistory(p, sid);
        // Q9: selama `replaying`, `getTurn()` mengembalikan null → request izin dari riwayat
        // dijawab `cancelled` dengan aman (tanpa kartu, tanpa event giliran).
        const answer = await p.ask("session/request_permission", {
          sessionId: sid,
          options: [...QWEN_PERMISSION_OPTIONS],
          toolCall: {
            toolCallId: "call_replay_perm",
            status: "pending",
            title: "dir (Menjalankan perintah dir di direktori kerja)",
            kind: "execute",
            rawInput: { command: "dir" },
            _meta: { toolName: "run_shell_command" },
          },
        });
        answers.push(answer);
        p.reply(m, p.loadResult());
      },
      "session/prompt": answering(["aman"]),
    });
    const { session, events } = createSession(peer, { resume: "qwen-ses-old" });
    const receipt = session.admitPrompt("lanjutkan", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    expect(answers).toHaveLength(1);
    expect(answers[0]!.result).toEqual({ outcome: { outcome: "cancelled" } });
    expect(ofType(events, SessionEventType.PermissionRequested)).toHaveLength(0);
    expect(ofType(events, SessionEventType.PermissionDenied)).toHaveLength(0);
    expect(ofType(events, SessionEventType.PermissionResolved)).toHaveLength(0);
    expect(payload(events.at(-1)!).resultType).toBe("success");
    await session.close();
  });

  it("prepends turns another engine answered, labelled from the registry (Assistant (Claude))", async () => {
    const history = [
      storedMessage("qwen-cli", "user", "ingat SAYA", 10),
      storedMessage("qwen-cli", "assistant", "SAYA dicatat", 11),
      storedMessage("claude-cli", "user", "ingat WARNA", 20),
      storedMessage("claude-cli", "assistant", "WARNA dicatat", 21),
    ];
    const memory = memoryStore(history);
    const prompts: RpcMessage[] = [];
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        prompts.push(m);
        const sid = String(m.params?.sessionId);
        p.update(sid, text(sid, "ok"));
        p.reply(m, promptResult());
      },
    });
    const { controller } = createController(peer, { sessionStore: memory.store });
    const receipt = await controller.admit("apa warna tadi?", selection, undefined, {
      traceContext,
    });
    if (receipt.kind === "started") await receipt.completion;

    const sent = promptTextOf(prompts[0]!);
    expect(sent).toContain("<conversation_catch_up>");
    // Giliran mesin lain berlabel dari registry (agentLabel engine Claude), bukan agentName.
    expect(sent).toContain("[User]\ningat WARNA");
    expect(sent).toContain("[Assistant (Claude)]\nWARNA dicatat");
    // Giliran Qwen sendiri tidak dikirim ulang (sesinya masih memegang konteks itu).
    expect(sent).not.toContain("SAYA dicatat");
    expect(sent.endsWith("apa warna tadi?")).toBe(true);
    // Transkrip menyimpan teks asli user tanpa blok catch-up.
    await until(
      () => memory.savedParts.some((part) => part.type === "text"),
      "stored user text",
    );
    const userText = memory.savedParts.find((part) => part.type === "text") as
      | { text: string }
      | undefined;
    expect(userText?.text).toBe("apa warna tadi?");
    await controller.close();
  });

  it("session lost (-32002): session/new, then the next prompt carries the whole history with per-engine labels", async () => {
    const memory = memoryStore([
      storedMessage("qwen-cli", "user", "fakta BLUEBERRY-42", 10),
      storedMessage("qwen-cli", "assistant", "dicatat qwen", 11),
      storedMessage("claude-cli", "assistant", "dicatat claude", 12),
    ]);
    // Id engine lama yang sudah tidak dikenal Qwen (mis. riwayat `~/.qwen/projects/...` dibersihkan).
    memory.entries.push({
      id: "fungu:qwen-cli-session-id:ses_qw_1",
      sessionID: sessionId,
      type: "fungu:qwen-cli-session-id",
      data: { qwenSessionId: "qwen-ses-gone" },
    });
    const prompts: RpcMessage[] = [];
    const peer = standardQwenPeer({
      "session/load": (p, m) => p.fail(m, -32002, "Session not found: qwen-ses-gone"),
      "session/prompt": (p, m) => {
        prompts.push(m);
        p.reply(m, promptResult());
      },
    });
    const { controller } = createController(peer, { sessionStore: memory.store });
    const first = await controller.admit("satu", selection, undefined, { traceContext });
    if (first.kind === "started") await first.completion;

    expect(peer.methods()).toContain("session/load");
    expect(peer.methods()).toContain("session/new");
    // Giliran yang memicu fallback hanya membawa catch-up lintas engine biasa (giliran Claude);
    // riwayat Qwen sendiri belum ikut karena kehilangan konteks baru diketahui saat boot.
    const firstSent = promptTextOf(prompts[0]!);
    expect(firstSent).toContain("[Assistant (Claude)]\ndicatat claude");
    expect(firstSent).not.toContain("BLUEBERRY-42");
    expect(firstSent).not.toContain("dicatat qwen");
    expect(firstSent.endsWith("satu")).toBe(true);
    // Id sesi baru tersimpan menggantikan id lama di entri yang sama.
    await until(
      () => memory.entries.some((entry) => entry.data.qwenSessionId === "qwen-ses-fake1"),
      "new stored qwen session id",
    );

    // Prompt berikutnya membawa SELURUH riwayat Fungu (engine kehilangan konteks lamanya):
    // giliran Qwen sendiri berlabel Qwen, giliran mesin lain berlabel Claude.
    const second = await controller.admit("lanjut", selection, undefined, { traceContext });
    if (second.kind === "started") await second.completion;
    const sent = promptTextOf(prompts[1]!);
    expect(sent).toContain("<conversation_catch_up>");
    expect(sent).toContain("[User]\nfakta BLUEBERRY-42");
    expect(sent).toContain("[Assistant (Qwen)]\ndicatat qwen");
    expect(sent).toContain("[Assistant (Claude)]\ndicatat claude");
    expect(sent.endsWith("lanjut")).toBe(true);
    await controller.close();
  });

  it("stores transcript rows under agent qwen-cli and exposes the Qwen label via the registry", async () => {
    const memory = memoryStore();
    const peer = standardQwenPeer({ "session/prompt": answering(["jawaban qwen"]) });
    const { controller } = createController(peer, { sessionStore: memory.store });
    const receipt = await controller.admit("prompt user", selection, undefined, { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    await until(
      () => memory.savedMessages.some((message) => message.role === "assistant"),
      "stored assistant row",
    );

    // `info.agent` = descriptor.agentName: catch-up (isOwn) dan label UI/cold resume membacanya.
    expect(memory.savedMessages.length).toBeGreaterThan(0);
    for (const message of memory.savedMessages) {
      expect(message.agent).toBe("qwen-cli");
    }
    expect(memory.savedMessages.some((message) => message.role === "user")).toBe(true);
    expect(memory.savedMessages.some((message) => message.role === "assistant")).toBe(true);
    // Label agen registry = `Qwen` (dipakai catch-up engine lain dan `catchUpLabel`).
    expect(externalEngineLabelForAgent("qwen-cli")).toBe("Qwen");
    expect(qwenExternalEngine.agentLabel).toBe("Qwen");
    await controller.close();
  });
});

describe("qwen runtime: effort (Q15)", () => {
  it("applies reasoning_effort via set_config_option before the prompt, after model and mode", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    const memory = memoryStore();
    const { controller, events } = createController(peer, { sessionStore: memory.store });
    const receipt = await controller.admit(
      "hi",
      { ...selection, options: { reasoningLevel: "high" } },
      undefined,
      { traceContext },
    );
    if (receipt.kind === "started") await receipt.completion;

    const setEffort = peer.received.find(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "reasoning_effort",
    );
    expect(setEffort?.params).toMatchObject({ configId: "reasoning_effort", value: "high" });
    expect(peer.currentEffortId).toBe("high");
    // Urutan: model → mode → effort → prompt (effort terakhir karena engine bisa menyetel
    // ulang thinking strength saat model diganti).
    const indexOf = (predicate: (m: RpcMessage) => boolean) => peer.received.findIndex(predicate);
    const effortIndex = indexOf(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "reasoning_effort",
    );
    const modelIndex = indexOf(
      (m) => m.method === "session/set_config_option" && m.params?.configId === "model",
    );
    const promptIndex = indexOf((m) => m.method === "session/prompt");
    expect(modelIndex).toBeLessThan(effortIndex);
    expect(effortIndex).toBeLessThan(promptIndex);
    // ModelSelected membawa effort supaya proyeksi/hydration melihat level giliran ini.
    const selected = payload(ofType(events, SessionEventType.ModelSelected)[0]!);
    expect(selected.modelSelection).toEqual({
      providerId: "qwen-cli",
      modelId: QWEN_MAX_MODEL,
      options: { reasoningLevel: "high" },
    });
    // Cold restore: entry model-selection ikut membawa effort.
    await until(
      () =>
        memory.entries.some(
          (entry) =>
            (entry.data.options as { reasoningLevel?: string } | undefined)?.reasoningLevel ===
            "high",
        ),
      "stored model selection with effort",
    );
    await controller.close();
  });

  it("skips an effort value outside the engine list without failing the turn", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext, effort: "ultra" });
    if (receipt.kind === "started") await receipt.completion;
    expect(
      peer.received.some(
        (m) => m.method === "session/set_config_option" && m.params?.configId === "reasoning_effort",
      ),
    ).toBe(false);
    const complete = payload(events.at(-1)!);
    expect(complete.resultType).toBe("success");
    await session.close();
  });

  it("keeps the engine value when the requested effort equals the current one", async () => {
    const peer = standardQwenPeer({ "session/prompt": answering(["ok"]) });
    const { session } = createSession(peer);
    // Default fake peer = `medium`; meminta nilai yang sama tidak mengirim apa pun.
    const receipt = session.admitPrompt("hi", { traceContext, effort: "medium" });
    if (receipt.kind === "started") await receipt.completion;
    expect(
      peer.received.some(
        (m) => m.method === "session/set_config_option" && m.params?.configId === "reasoning_effort",
      ),
    ).toBe(false);
    await session.close();
  });

  it("parseQwenConfig reads reasoning_effort levels and current value (Q15)", () => {
    const peer = standardQwenPeer();
    const parsed = parseQwenConfig(peer.sessionNewResult(), {
      modelIds: [],
      currentModelId: null,
      currentModeId: null,
    });
    expect(parsed.effortIds).toEqual(["none", "low", "medium", "high"]);
    expect(parsed.currentEffortId).toBe("medium");
    peer.applyConfigOption("reasoning_effort", "low");
    const after = parseQwenConfig({ configOptions: peer.configOptions() }, parsed);
    expect(after.currentEffortId).toBe("low");
    expect(after.effortIds).toEqual(["none", "low", "medium", "high"]);
  });
});

describe("qwen runtime: kuota langganan reaktif (Q16)", () => {
  // Bentuk nyata qwen-code `#endFailedModelRound`: RequestError(-32603, errorMessage,
  // {details, subscriptionQuota}) dengan resetAt unix detik.
  const resetAtSeconds = 1_797_600_000;
  const quotaErrorData = {
    details: "You've used up your weekly credits. Please try again after the reset.",
    subscriptionQuota: {
      type: "subscription_quota",
      memberType: "pro",
      resetAt: resetAtSeconds,
      requestId: "req_1",
    },
  };
  const quotaMessage = "You've used up your weekly credits. Please try again after the reset.";

  it("turns a prompt rejected with data.subscriptionQuota into engineQuota on ModelComplete", async () => {
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => p.fail(m, -32603, quotaMessage, quotaErrorData),
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;

    const complete = payload(ofType(events, SessionEventType.ModelComplete)[0]!);
    expect(complete.engineQuota).toMatchObject({
      engine: "qwen-cli",
      engineLabel: "Qwen",
      status: "exhausted",
      window: "weekly",
      plan: "pro",
      resetAt: new Date(resetAtSeconds * 1000).toISOString(),
    });
    expect(typeof complete.engineQuota.updatedAt).toBe("string");
    // Pesan kuota Qwen sudah ramah user dan diteruskan apa adanya (fallback klasifikasi).
    const error = payload(ofType(events, SessionEventType.TurnError)[0]!).error;
    expect(error.code).toBe("fungu.qwen.error");
    expect(error.message).toContain("weekly credits");
    await session.close();
  });

  it("keeps the last quota snapshot on later ModelComplete events (patch usage mengganti kunci utuh)", async () => {
    let failed = false;
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => {
        const sid = String(m.params?.sessionId);
        if (!failed) {
          failed = true;
          p.fail(m, -32603, quotaMessage, quotaErrorData);
          return;
        }
        p.update(sid, text(sid, "ok"));
        p.reply(m, promptResult());
      },
    });
    const { session, events } = createSession(peer);
    const first = session.admitPrompt("one", { traceContext });
    if (first.kind === "started") await first.completion;
    const second = session.admitPrompt("two", { traceContext });
    if (second.kind === "started") await second.completion;

    const completes = ofType(events, SessionEventType.ModelComplete).map(payload);
    expect(completes.length).toBe(2);
    expect(completes[1]!.engineQuota).toMatchObject({ engine: "qwen-cli", status: "exhausted" });
    await session.close();
  });

  it("emits no engineQuota for ordinary prompt failures without quota data", async () => {
    const peer = standardQwenPeer({
      "session/prompt": (p, m) => p.fail(m, -32603, "Model call failed"),
    });
    const { session, events } = createSession(peer);
    const receipt = session.admitPrompt("hi", { traceContext });
    if (receipt.kind === "started") await receipt.completion;
    const complete = payload(ofType(events, SessionEventType.ModelComplete)[0]!);
    expect(complete.engineQuota).toBeUndefined();
    await session.close();
  });
});
