// Fungu: fake `qwen --acp` peer untuk tes runtime Qwen (docs/fungu/qwen-cli.md, Q7). Berbicara
// ACP JSON-RPC lewat AcpClient yang sama dengan engine, tanpa proses nyata. Meniru qwen 0.29.8
// (Temuan Q0): result `session/new` = `{sessionId, models, modes, configOptions}` dengan
// `options` configOptions array string polos, `session/set_config_option` menjawab daftar
// `configOptions` penuh terbaru, result `session/load` = `{modes, models}` (bukan kosong),
// replay riwayat tiba SEBELUM result load, sesi hilang `-32002`, auth `-32000`, dan mode
// default binary = `auto`.
import { AcpClient } from "@zcode/shared/acp";
import type { AcpProcessHandle, StartAcpProcessOptions } from "../src/acp-engine/index.js";

export interface RpcMessage {
  jsonrpc: "2.0";
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** modelId berlangganan berformat `<base>(<authType>)` dan diperlakukan opaque (Q0). */
export const QWEN_MAX_MODEL = "qwen4-max(qwen-subscription)";
export const QWEN_FLASH_MODEL = "qwen3.8-flash(qwen-subscription)";

export const QWEN_AVAILABLE_MODELS = [
  { modelId: QWEN_MAX_MODEL, name: "Qwen4-Max" },
  { modelId: "qwen3.8-max(qwen-subscription)", name: "Qwen3.8-Max" },
  { modelId: QWEN_FLASH_MODEL, name: "Qwen3.8-Flash" },
];

export const QWEN_MODE_IDS = ["plan", "default", "auto-edit", "auto", "yolo"];

/** Mode default sesi ACP yang baru dibuat binary qwen = `auto` (Q0) — tidak boleh diandalkan. */
export const QWEN_DEFAULT_MODE = "auto";

/** Opsi `session/request_permission` exec persis seperti probe Q0 (mode `default`). */
export const QWEN_PERMISSION_OPTIONS = [
  { optionId: "proceed_always_project", name: "Always Allow in project: dir", kind: "allow_always" },
  { optionId: "proceed_always_user", name: "Always Allow for user: dir", kind: "allow_always" },
  { optionId: "proceed_once", name: "Allow", kind: "allow_once" },
  { optionId: "cancel", name: "Reject", kind: "reject_once" },
];

/**
 * Opsi izin edit (qwen-code v0.29.8 `permissionUtils.ts` case `edit`): `proceed_always` adalah
 * allow_always untuk edit (bukan `proceed_always_project` milik exec/mcp).
 */
export const QWEN_EDIT_PERMISSION_OPTIONS = [
  { optionId: "proceed_always", name: "Always allow edits", kind: "allow_always" },
  { optionId: "proceed_once", name: "Allow", kind: "allow_once" },
  { optionId: "cancel", name: "Reject", kind: "reject_once" },
];

/**
 * Opsi keluar plan (qwen-code v0.29.8 `permissionUtils.ts` case `plan`) — perangkap Q9:
 * `restore_previous` adalah opsi allow_once PERTAMA, padahal papan Q9 menetapkan
 * "keluar plan, setujui → `proceed_once`" (mode adalah wilayah Fungu, lihat qwenPermission.ts).
 */
export const QWEN_PLAN_PERMISSION_OPTIONS = [
  { optionId: "restore_previous", name: "Yes, restore previous mode (default)", kind: "allow_once" },
  { optionId: "proceed_always", name: "Yes, and auto-accept edits", kind: "allow_always" },
  { optionId: "proceed_once", name: "Yes, and manually approve edits", kind: "allow_once" },
  { optionId: "cancel", name: "No, keep planning (esc)", kind: "reject_once" },
];

/**
 * Opsi `session/request_permission` kartu pertanyaan `ask_user_question` (qwen-code
 * `permissionUtils.toPermissionOptions` case `ask_user_question`): hanya Submit/Cancel —
 * jawaban user dikirim klien sebagai field top-level `answers` berkunci indeks pertanyaan.
 */
export const QWEN_QUESTION_PERMISSION_OPTIONS = [
  { optionId: "proceed_once", name: "Submit", kind: "allow_once" },
  { optionId: "cancel", name: "Cancel", kind: "reject_once" },
];

export const REPLAYED_QUESTION = "pertanyaan lama";
export const REPLAYED_ANSWER = "jawaban lama";
export const REPLAYED_THOUGHT = "pikiran lama";
export const REPLAYED_TOOL_TITLE = "ReadFile: README.md";

/**
 * Q0 (probe 0.29.8): replay `session/load` tiba sebagai 12 `session/update` SEBELUM result —
 * `user_message_chunk` ×2, `agent_thought_chunk` ×2, `agent_message_chunk` ×4, `tool_call` ×2,
 * `tool_call_update` ×2, setiap update membawa `_meta.qwenTranscript.sourceRecordIds`.
 * `tool_call` replay sudah bentuk gabungan (status `in_progress`, `rawInput` terisi) — bukan
 * urutan pending→lengkap seperti live. Adapter wajib menelan semuanya (Fungu sudah punya
 * transkripnya; flag `replaying` di acp-engine/acpSession.ts).
 */
export function replayQwenHistory(peer: QwenFakePeer, sessionId: string): void {
  const transcriptMeta = (recordId: string) => ({
    timestamp: 1796855660039,
    qwenTranscript: { sourceRecordIds: [recordId], segmentId: `${recordId}:0` },
  });
  for (const cycle of ["1", "2"]) {
    peer.update(sessionId, {
      sessionUpdate: "user_message_chunk",
      content: { type: "text", text: REPLAYED_QUESTION },
      _meta: transcriptMeta(`rec_u${cycle}`),
    });
    peer.update(sessionId, {
      sessionUpdate: "agent_thought_chunk",
      content: { type: "text", text: REPLAYED_THOUGHT },
      _meta: transcriptMeta(`rec_t${cycle}`),
    });
    peer.update(sessionId, {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: REPLAYED_ANSWER },
      _meta: transcriptMeta(`rec_a${cycle}`),
    });
    peer.update(sessionId, {
      sessionUpdate: "tool_call",
      toolCallId: `call_replay_${cycle}`,
      status: "in_progress",
      title: REPLAYED_TOOL_TITLE,
      kind: "read",
      content: [],
      locations: [{ path: "C:\\w\\README.md", line: null }],
      rawInput: { file_path: "C:\\w\\README.md" },
      _meta: { toolName: "read_file", titleIsMachine: true, ...transcriptMeta(`rec_tc${cycle}`) },
    });
    peer.update(sessionId, {
      sessionUpdate: "tool_call_update",
      toolCallId: `call_replay_${cycle}`,
      status: "completed",
      content: [{ type: "content", content: { type: "text", text: "# riwayat lama" } }],
      rawOutput: "",
      _meta: { toolName: "read_file", durationMs: 9, ...transcriptMeta(`rec_tu${cycle}`) },
    });
    peer.update(sessionId, {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: REPLAYED_ANSWER },
      _meta: transcriptMeta(`rec_a2${cycle}`),
    });
  }
}

/** Result `initialize` nyata qwen 0.29.8 (disederhanakan; `initialize` tidak pernah menolak). */
export function qwenInitializeResult(): Record<string, unknown> {
  return {
    protocolVersion: 1,
    agentInfo: { name: "qwen-code", title: "Qwen Code", version: "0.29.8" },
    authMethods: [],
    agentCapabilities: {
      loadSession: true,
      promptCapabilities: { image: true, audio: true, embeddedContext: true },
      sessionCapabilities: { list: {}, resume: {} },
      mcpCapabilities: { sse: true, http: true },
    },
  };
}

type Handler = (peer: QwenFakePeer, message: RpcMessage) => void | Promise<void>;

/** Agen qwen tiruan dengan state config; `received` merekam setiap pesan client -> agen. */
export class QwenFakePeer {
  readonly received: RpcMessage[] = [];
  readonly spawns: StartAcpProcessOptions[] = [];
  client: AcpClient | null = null;
  killed = 0;
  alive = false;
  /** State config terbaru: respons `set_config_option` satu-satunya sumber `currentValue` (Q0). */
  currentModelId = QWEN_MAX_MODEL;
  currentModeId = QWEN_DEFAULT_MODE;
  currentEffortId = "medium";
  private readonly answers = new Map<number | string, (message: RpcMessage) => void>();
  private nextAgentRequestId = 1000;
  private exitResolve: ((value: { error: string | null }) => void) | null = null;

  constructor(readonly handlers: Record<string, Handler> = {}) {}

  on(method: string, handler: Handler): void {
    this.handlers[method] = handler;
  }

  reply(message: RpcMessage, result: unknown): void {
    this.push({ jsonrpc: "2.0", id: message.id, result });
  }

  fail(message: RpcMessage, code: number, text: string, data?: unknown): void {
    this.push({
      jsonrpc: "2.0",
      id: message.id,
      error: data === undefined ? { code, message: text } : { code, message: text, data },
    });
  }

  update(sessionId: string, update: Record<string, unknown>): void {
    this.push({ jsonrpc: "2.0", method: "session/update", params: { sessionId, update } });
  }

  /** Agen -> klien request (mis. `session/request_permission`); resolve dengan pesan jawaban klien. */
  ask(method: string, params: Record<string, unknown>): Promise<RpcMessage> {
    const id = this.nextAgentRequestId++;
    return new Promise((resolve) => {
      this.answers.set(id, resolve);
      this.push({ jsonrpc: "2.0", id, method, params });
    });
  }

  exit(error: string | null): void {
    this.alive = false;
    this.exitResolve?.({ error });
  }

  private push(message: RpcMessage): void {
    this.client?.push(`${JSON.stringify(message)}\n`);
  }

  methods(): string[] {
    return this.received.flatMap((m) => (m.method ? [m.method] : []));
  }

  /** Bentuk `configOptions` nyata Q0: `options` array string polos + entri tak dikenal. */
  configOptions(): Record<string, unknown>[] {
    return [
      {
        id: "mode",
        category: "mode",
        type: "select",
        currentValue: this.currentModeId,
        options: [...QWEN_MODE_IDS],
      },
      {
        id: "model",
        category: "model",
        type: "select",
        currentValue: this.currentModelId,
        options: QWEN_AVAILABLE_MODELS.map((model) => model.modelId),
      },
      {
        id: "workflow_mode",
        type: "select",
        currentValue: "off",
        options: ["off"],
        _meta: { "qwen.workflowMode": { available: false, effective: false } },
      },
      {
        id: "reasoning_effort",
        category: "thought_level",
        type: "select",
        currentValue: this.currentEffortId,
        options: ["none", "low", "medium", "high"],
      },
    ];
  }

  applyConfigOption(configId: string, value: string): void {
    if (configId === "model") this.currentModelId = value;
    else if (configId === "mode") this.currentModeId = value;
    else if (configId === "reasoning_effort") this.currentEffortId = value;
  }

  /** Result `session/new` nyata (Q0, disederhanakan). */
  sessionNewResult(): Record<string, unknown> {
    return {
      sessionId: "qwen-ses-fake1",
      _meta: { generatedUi: { version: 1, enabled: false, reason: "unsupported-client" } },
      models: {
        currentModelId: this.currentModelId,
        availableModels: QWEN_AVAILABLE_MODELS,
      },
      modes: {
        currentModeId: this.currentModeId,
        availableModes: QWEN_MODE_IDS.map((id) => ({ id })),
      },
      configOptions: this.configOptions(),
    };
  }

  /** Result `session/load` = `{modes, models}` lengkap, TANPA configOptions (Q0). */
  loadResult(): Record<string, unknown> {
    return {
      models: {
        currentModelId: this.currentModelId,
        availableModels: QWEN_AVAILABLE_MODELS,
      },
      modes: {
        currentModeId: this.currentModeId,
        availableModes: QWEN_MODE_IDS.map((id) => ({ id })),
      },
    };
  }

  /** Seam yang dipakai sebagai `AcpSessionOptions.start` / `AcpControllerSeams.start`. */
  readonly start = async (options: StartAcpProcessOptions): Promise<AcpProcessHandle> => {
    this.spawns.push(options);
    this.alive = true;
    const exited = new Promise<{ error: string | null }>((resolve) => {
      this.exitResolve = resolve;
    });
    const client = new AcpClient({
      write: (line) => {
        const message = JSON.parse(line) as RpcMessage;
        this.received.push(message);
        if (message.method === undefined && message.id !== undefined) {
          const answer = this.answers.get(message.id);
          this.answers.delete(message.id);
          answer?.(message);
          return;
        }
        const handler = this.handlers[message.method ?? ""];
        // Deliver asynchronously like a real pipe so the client can register its request first.
        queueMicrotask(() => void handler?.(this, message));
      },
      onNotification: options.onNotification,
      onRequest: options.onRequest,
    });
    this.client = client;
    const peer = this;
    void exited.then(({ error }) => client.close(new Error(error ?? "qwen process stopped")));
    return {
      client,
      exited,
      get alive() {
        return peer.alive;
      },
      kill: () => {
        peer.killed += 1;
        peer.exit(null);
      },
    };
  };
}

/** Handshake standar qwen 0.29.8; prompt diisi per tes. */
export function standardQwenPeer(overrides: Record<string, Handler> = {}): QwenFakePeer {
  return new QwenFakePeer({
    initialize: (p, m) => p.reply(m, qwenInitializeResult()),
    "session/new": (p, m) => p.reply(m, p.sessionNewResult()),
    "session/load": (p, m) => p.reply(m, p.loadResult()),
    "session/set_config_option": (p, m) => {
      p.applyConfigOption(String(m.params?.configId), String(m.params?.value));
      p.reply(m, { configOptions: p.configOptions() });
    },
    ...overrides,
  });
}
