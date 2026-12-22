// ============================================================
// Claude Agent SDK sebagai `LanguageModel` ai v6 (docs/fungu/claude-sebagai-model.md)
// ============================================================
//
// Modul managed `claude-agent-model`. Pembungkus `LanguageModelV3` yang menjalankan `claude`
// milik user lewat SDK resmi; login langganan dipakai apa adanya (tanpa API key, token tidak
// pernah dibaca Fungu). Tool ZCode diberikan lewat server MCP in-process dan panggilannya
// ditahan sampai runtime ZCode mengeksekusinya (lihat `claude-agent-sessions.ts` untuk alurnya).

import { tmpdir } from "node:os";
import type { LanguageModel } from "ai";
import type { Logger } from "@zcode/contracts";
import { CLAUDE_AGENT_PROVIDER_ID, sanitizeClaudeChatEnv } from "@zcode/shared/claude-cli";
import { resolveClaudeExecutable } from "@zcode/shared/claude-agent/node";
import {
  ClaudeAgentRequestError,
  classifyClaudeAgentThrown,
  isClaudeAgentRequestError,
} from "./claude-agent-error.js";
import {
  defaultClaudeAgentCheckpoints,
  tailKey,
  type ClaimedCheckpoint,
  type ClaudeAgentCheckpoints,
} from "./claude-agent-checkpoints.js";
import { ClaudeAgentSession } from "./claude-agent-session.js";
import {
  defaultClaudeAgentSessions,
  type ClaudeAgentSessionRegistry,
  type RestartReason,
} from "./claude-agent-sessions.js";
import {
  CLAUDE_AGENT_MCP_SERVER_NAME,
  CLAUDE_AGENT_TOOL_PREFIX,
  PendingToolCalls,
  createToolNameResolver,
  createToolServer,
  type ClaudeAgentCreateSdkMcpServer,
} from "./claude-agent-tools.js";
import { createClaudeStreamConverter, type ClaudeAgentStreamPart } from "./convert-claude-stream.js";
import {
  buildContent,
  splitPrompt,
  toClaudeToolResult,
  toolCallIdsInHistory,
  trailingToolResults,
} from "./convert-to-claude-prompt.js";
import { loadClaudeAgentSdk } from "./sdk-loader.js";
import type {
  ClaudeAgentMessage,
  ClaudeAgentQuery,
  ClaudeAgentQueryOptions,
  ClaudeToolResult,
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3FunctionTool,
  LanguageModelV3GenerateResult,
  LanguageModelV3Warning,
} from "./types.js";

/**
 * Setting Claude Code yang menduplikasi milik runtime ZCode dimatikan (aturan 4 spec).
 * Subset isolasi opencode yang relevan untuk jalur ini. `undefined` = hapus dari env.
 */
const CLAUDE_AGENT_ISOLATION_ENV: Readonly<Record<string, string | undefined>> = {
  CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  DISABLE_AUTO_COMPACT: "1",
  CLAUDE_CODE_ENABLE_AWAY_SUMMARY: "0",
  // Pencarian tool milik Claude Code mati: penundaan tool MCP/non-inti dilakukan runtime ZCode lewat
  // ToolSearch Local (capability `toolSearch.forceLocal`), jadi yang sampai ke sini sudah daftar ringkas.
  ENABLE_TOOL_SEARCH: "false",
  CLAUDE_CODE_DISABLE_ADVISOR_TOOL: "1",
  CLAUDE_CODE_DISABLE_NONSTREAMING_FALLBACK: "1",
  CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK: "1",
  // Pemotongan keluaran tool milik ZCode, bukan milik `claude`.
  MAX_MCP_OUTPUT_TOKENS: "200000",
  // TTL titik cache `claude` harus sama dengan titik cache Fungu (1 jam) di semua jenis login; campuran
  // 5 menit lalu 1 jam ditolak API (400).
  ENABLE_PROMPT_CACHING_1H: "1",
  FORCE_PROMPT_CACHING_5M: undefined,
  // Batas waktu tool dari shell user akan menggagalkan tool ZCode yang menunggu izin atau berjalan lama.
  MCP_TOOL_TIMEOUT: undefined,
  // Override effort/jendela konteks dari shell user akan mengalahkan opsi per request.
  CLAUDE_CODE_EFFORT_LEVEL: undefined,
  CLAUDE_CODE_AUTO_COMPACT_WINDOW: undefined,
  // `CLAUDE_CODE_SIMPLE` melewati OAuth, sehingga langganan tidak terpakai.
  CLAUDE_CODE_SIMPLE: undefined,
};

/** Level effort yang diterima SDK (`supportedEffortLevels` model). */
const CLAUDE_AGENT_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
type ClaudeAgentEffort = (typeof CLAUDE_AGENT_EFFORTS)[number];

/** Subset SDK yang dipakai model; `typeof` modul SDK asli memenuhinya. */
export interface ClaudeAgentSdkSurface {
  readonly query: ClaudeAgentQuery;
  readonly createSdkMcpServer?: ClaudeAgentCreateSdkMcpServer;
}

export interface ClaudeAgentModelDependencies {
  /** `query()` suntikan (tes). Tanpa ini SDK dimuat lewat `loadClaudeAgentSdk()`. */
  readonly query?: ClaudeAgentQuery;
  /** `createSdkMcpServer()` suntikan (tes). Bersama `query`; tanpa ini tool tidak bisa ditawarkan dan request gagal. */
  readonly createSdkMcpServer?: ClaudeAgentCreateSdkMcpServer;
  /** Pemuat SDK pengganti; default `loadClaudeAgentSdk`. */
  readonly loadSdk?: () => Promise<ClaudeAgentSdkSurface>;
  /** Path binary `claude` milik user. Default: `FUNGU_CLAUDE_BIN` lalu `PATH`. */
  readonly executable?: string;
  /** Folder kerja proses `claude`; tool bawaannya mati jadi tidak dibaca. Default: folder sementara OS. */
  readonly cwd?: string;
  /** Env sumber sebelum dibersihkan; default `process.env`. */
  readonly env?: NodeJS.ProcessEnv;
  readonly logger?: Logger;
  /** Registri proses yang diparkir; default bersama seluruh proses (model dibuat ulang per request). */
  readonly sessions?: ClaudeAgentSessionRegistry;
  /** Penunjuk sesi `claude` yang bisa dilanjutkan; default di folder data ZCode. */
  readonly checkpoints?: ClaudeAgentCheckpoints;
  /** Dipanggil untuk pesan `system/init`; probe memakainya membuktikan sumber kredensial. */
  readonly onInit?: (init: { model: string; apiKeySource: string }) => void;
}

/**
 * Env anak untuk proses `claude`: bersih dari API key dan penanda "sesi Claude lain"
 * (sama dengan jalur `claude-cli`, lihat docs/fungu/claude-subscription.md), lalu isolasi
 * setting Claude Code. Env anak ditulis penuh karena SDK memakai `options.env` apa adanya.
 */
export function buildClaudeAgentEnv(source: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...sanitizeClaudeChatEnv(source) };
  for (const [name, value] of Object.entries(CLAUDE_AGENT_ISOLATION_ENV)) {
    if (value === undefined) delete env[name];
    else env[name] = value;
  }
  return env;
}

interface PreparedRequest {
  readonly tools: readonly LanguageModelV3FunctionTool[];
  readonly system: string;
  readonly conversation: ReturnType<typeof splitPrompt>["conversation"];
  readonly effort?: ClaudeAgentEffort;
  readonly maxOutputTokens?: number;
  readonly sessionKey?: string;
  /** Sesi disimpan dan bisa dilanjutkan; `false` untuk permintaan sekali pakai (judul, verifier). */
  readonly persist: boolean;
  /** Opsi yang hanya berlaku saat proses dimulai; berubah di tengah putaran tool berarti restart (R4). */
  readonly signature: string;
  readonly warnings: LanguageModelV3Warning[];
}

export class ClaudeAgentLanguageModel implements LanguageModelV3 {
  readonly specificationVersion = "v3" as const;
  readonly provider = CLAUDE_AGENT_PROVIDER_ID;
  readonly supportedUrls = {};

  constructor(
    readonly modelId: string,
    private readonly dependencies: ClaudeAgentModelDependencies,
  ) {}

  /** Mengumpulkan stream (ZCode memakai `generateText` untuk judul, compact, verifier). */
  async doGenerate(options: LanguageModelV3CallOptions): Promise<LanguageModelV3GenerateResult> {
    const { stream } = await this.doStream(options);
    return collectStream(stream);
  }

  async doStream(options: LanguageModelV3CallOptions) {
    const request = prepareRequest(options, this.modelId);
    const { dependencies, modelId } = this;
    const registry = dependencies.sessions ?? defaultClaudeAgentSessions;
    const checkpoints = request.persist
      ? (dependencies.checkpoints ??
        defaultClaudeAgentCheckpoints(dependencies.env ?? process.env, dependencies.logger))
      : undefined;
    const signal = options.abortSignal;
    let session: ClaudeAgentSession | undefined;
    let parked = false;
    let cancelled = false;
    let converter: ReturnType<typeof createClaudeStreamConverter> | undefined;

    // Abort dari pemanggil mematikan proses `claude` (kecuali sudah diparkir menunggu tool:
    // proses itu bukan milik request ini lagi dan dibersihkan TTL registri).
    const onAbort = () => {
      if (!parked) session?.stop();
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const stream = new ReadableStream<ClaudeAgentStreamPart>({
      start: (controller) => {
        controller.enqueue({ type: "stream-start", warnings: request.warnings });
        void (async () => {
          try {
            const sdk = await resolveSdk(dependencies);
            if (signal?.aborted) throw abortError(signal);
            const results = trailingToolResults(request.conversation);
            const acquire = {
              request,
              results,
              registry,
              checkpoints,
              dependencies,
              modelId,
              sdk,
              onSession: (created: ClaudeAgentSession) => {
                session = created;
                // Abort yang datang saat proses masih dimulai.
                if (signal?.aborted) created.stop();
              },
            };
            let outcome = await acquireSession(acquire);
            session = outcome.session;
            converter = createClaudeStreamConverter({
              resolveToolName: createToolNameResolver(request.tools),
            });
            let reported = 0;
            let initChecked = false;
            let answered = false;
            let failed = false;
            let replyText = "";
            // Pesan terakhir di transkrip `claude`: titik yang bisa dilanjutkan request berikutnya.
            let tail: ClaudeTail | undefined;
            while (converter.outcome === undefined) {
              const message = await session.next();
              if (cancelled) return;
              if (!answered && outcome.resumed && isMissingTranscript(message)) {
                // Transkrip sudah dibersihkan `claude`: buang penunjuknya dan coba titik yang lebih awal
                // (atau sesi baru). Belum ada token terpakai, dan ZCode belum menerima apa pun.
                dependencies.logger?.info("Claude Agent saved session is gone; rebuilding", {
                  model: modelId,
                });
                session.stop();
                await checkpoints?.forget(outcome.resumed.key);
                outcome = await acquireSession({ ...acquire, restarted: true });
                session = outcome.session;
                initChecked = false;
                continue;
              }
              if (!answered && message.type === "stream_event") {
                answered = true;
                // Semua hasil tool sudah tercatat di transkrip saat jawaban berikutnya mulai.
                const key = tail && results.size > 0 ? tailKey(request.conversation) : undefined;
                if (key && tail) checkpoints?.remember(key, { ...tail, advanced: true });
              }
              tail = tailOf(message) ?? tail;
              if (!initChecked && message.type === "system" && message.subtype === "init") {
                initChecked = true;
                observeInit(message, {
                  dependencies,
                  registry,
                  session,
                  restart: outcome.restart,
                  expectTools: request.tools.length > 0,
                });
              }
              for (const part of converter.push(message)) {
                controller.enqueue(part);
                if (part.type === "text-delta") replyText += part.delta;
                if (part.type === "error") failed = true;
                if (part.type === "error" && isClaudeAgentRequestError(part.error)) {
                  // Teks mentah Claude hanya ada di `cause`; runner ZCode membungkus ulang errornya.
                  dependencies.logger?.warn("Claude Agent request failed", {
                    model: modelId,
                    code: part.error.code,
                    claudeMessage: part.error.cause?.message,
                  });
                }
              }
              // Tool yang baru dilaporkan: tandai menunggu hasil sebelum handler MCP-nya dipanggil.
              for (; reported < converter.toolCalls.length; reported++) {
                session.pending.expect(converter.toolCalls[reported]!.id);
              }
            }
            if (converter.outcome === "tools") {
              registry.park({
                session,
                signature: request.signature,
                waiting: converter.toolCalls.map((call) => call.id),
                ...(request.sessionKey ? { sessionKey: request.sessionKey } : {}),
              });
              parked = true;
            } else {
              const key = tailKey([
                ...request.conversation,
                { role: "assistant", content: [{ type: "text", text: replyText }] },
              ]);
              if (checkpoints && key && tail && !failed && replyText.trim()) {
                await checkpoints.save(key, { ...tail, advanced: false });
              }
              // Sesi yang disimpan ditutup baik-baik supaya `claude` selesai menulis transkripnya.
              if (checkpoints && !failed) session.finish();
              else session.stop();
            }
            if (!cancelled) controller.close();
          } catch (error) {
            if (!parked) session?.stop();
            if (cancelled) return;
            const failure = signal?.aborted
              ? abortError(signal)
              : classifyClaudeAgentThrown(error, converter?.quota);
            dependencies.logger?.warn("Claude Agent query failed", {
              model: modelId,
              error: error instanceof Error ? error.message : String(error),
            });
            controller.error(failure);
          } finally {
            signal?.removeEventListener("abort", onAbort);
          }
        })();
      },
      cancel: () => {
        cancelled = true;
        signal?.removeEventListener("abort", onAbort);
        if (!parked) session?.stop();
      },
    });
    return { stream };
  }
}

/** Bungkus sebagai `LanguageModel` ai v6 (alias tipe union string | V2 | V3). */
export function createClaudeAgentLanguageModel(
  modelId: string,
  dependencies: ClaudeAgentModelDependencies = {},
): LanguageModel {
  return new ClaudeAgentLanguageModel(modelId, dependencies);
}

// ------------------------------------------------------------
// Persiapan request
// ------------------------------------------------------------

function prepareRequest(options: LanguageModelV3CallOptions, modelId: string): PreparedRequest {
  const warnings: LanguageModelV3Warning[] = [];
  const offered =
    options.toolChoice?.type === "none"
      ? []
      : (options.tools ?? []).filter(
          (tool): tool is LanguageModelV3FunctionTool => tool.type === "function",
        );
  if ((options.tools ?? []).some((tool) => tool.type !== "function")) {
    warnings.push({ type: "unsupported", feature: "provider-defined tools" });
  }
  if (options.toolChoice?.type === "required" || options.toolChoice?.type === "tool") {
    warnings.push({ type: "unsupported", feature: "toolChoice", details: "Claude Agent decides tool use itself" });
  }
  for (const feature of [
    "temperature",
    "topP",
    "topK",
    "seed",
    "presencePenalty",
    "frequencyPenalty",
  ] as const) {
    if (options[feature] !== undefined) warnings.push({ type: "unsupported", feature });
  }
  if (options.stopSequences?.length) warnings.push({ type: "unsupported", feature: "stopSequences" });

  const { system: baseSystem, conversation } = splitPrompt(options.prompt);
  const system = withJsonInstruction(baseSystem, options.responseFormat);
  const settings = options.providerOptions?.[CLAUDE_AGENT_PROVIDER_ID];
  const effort = parseEffort(settings?.effort);
  const sessionKey = typeof settings?.sessionKey === "string" ? settings.sessionKey : undefined;
  const signature = JSON.stringify([
    modelId,
    system,
    effort ?? null,
    options.maxOutputTokens ?? null,
    offered.map((tool) => [tool.name, tool.description ?? "", tool.inputSchema]),
  ]);
  return {
    tools: offered,
    system,
    conversation,
    ...(effort ? { effort } : {}),
    ...(options.maxOutputTokens !== undefined ? { maxOutputTokens: options.maxOutputTokens } : {}),
    ...(sessionKey ? { sessionKey } : {}),
    persist: conversation.length > 1 || offered.length > 0,
    signature,
    warnings,
  };
}

function withJsonInstruction(
  system: string,
  format: LanguageModelV3CallOptions["responseFormat"],
): string {
  if (format?.type !== "json") return system;
  const schema = format.schema ? ` that matches this JSON schema: ${JSON.stringify(format.schema)}` : "";
  const instruction = `Reply with a single JSON value${schema} and nothing else: no prose, no code fences.`;
  return system ? `${system}\n\n${instruction}` : instruction;
}

function parseEffort(value: unknown): ClaudeAgentEffort | undefined {
  if (value === undefined) return undefined;
  const effort = CLAUDE_AGENT_EFFORTS.find((level) => level === value);
  if (effort) return effort;
  throw new Error(`Claude Agent effort must be one of: ${CLAUDE_AGENT_EFFORTS.join(", ")}`);
}

function abortError(signal: AbortSignal): Error {
  const reason: unknown = signal.reason;
  if (reason instanceof Error) return reason;
  const error = new Error("Claude Agent request was aborted");
  error.name = "AbortError";
  return error;
}

// ------------------------------------------------------------
// Memperoleh proses `claude`: lanjutkan yang diparkir, atau mulai baru
// ------------------------------------------------------------

async function resolveSdk(dependencies: ClaudeAgentModelDependencies): Promise<ClaudeAgentSdkSurface> {
  if (dependencies.query) {
    return { query: dependencies.query, createSdkMcpServer: dependencies.createSdkMcpServer };
  }
  const load = dependencies.loadSdk ?? loadClaudeAgentSdk;
  return load();
}

async function resolveExecutable(dependencies: ClaudeAgentModelDependencies): Promise<string> {
  if (dependencies.executable) return dependencies.executable;
  const executable = await resolveClaudeExecutable(dependencies.env ?? process.env);
  if (!executable) {
    throw new ClaudeAgentRequestError(
      "Claude CLI is not installed. Install it and run `claude auth login`, then retry.",
      { code: "fungu.claude.cliNotFound", cause: new Error("claude binary not found") },
    );
  }
  return executable;
}

interface AcquiredSession {
  readonly session: ClaudeAgentSession;
  /** Alasan proses lama tidak bisa dilanjutkan, bila request ini memulai proses baru karenanya. */
  readonly restart?: RestartReason;
  /** Titik percakapan yang dilanjutkan, bila proses ini meneruskan sesi yang disimpan. */
  readonly resumed?: ClaimedCheckpoint;
}

type ClaudeTail = { readonly sessionId: string; readonly messageId: string };

/** Pesan yang menjadi mata rantai transkrip utama (assistant dan hasil tool, bukan milik subagent). */
function tailOf(message: ClaudeAgentMessage): ClaudeTail | undefined {
  if (message.type !== "assistant" && message.type !== "user") return undefined;
  if (message.parent_tool_use_id !== null || !message.uuid || !message.session_id) return undefined;
  if (message.type === "assistant" && message.error) return undefined;
  return { sessionId: message.session_id, messageId: message.uuid };
}

/** `claude` menolak `resume` karena sesi atau pesannya tidak ada lagi di transkrip. */
function isMissingTranscript(message: ClaudeAgentMessage): boolean {
  if (message.type !== "result" || message.subtype === "success") return false;
  return (message.errors ?? []).some((text) =>
    /^No (conversation found with session ID|message found with message\.uuid)/u.test(text),
  );
}

async function acquireSession(input: {
  readonly request: PreparedRequest;
  readonly results: ReturnType<typeof trailingToolResults>;
  readonly registry: ClaudeAgentSessionRegistry;
  readonly checkpoints: ClaudeAgentCheckpoints | undefined;
  /** Percobaan ulang karena transkrip hilang: proses yang diparkir sudah diurus percobaan pertama. */
  readonly restarted?: boolean;
  readonly dependencies: ClaudeAgentModelDependencies;
  readonly modelId: string;
  readonly sdk: ClaudeAgentSdkSurface;
  readonly onSession: (session: ClaudeAgentSession) => void;
}): Promise<AcquiredSession> {
  const { request, results, registry, dependencies } = input;
  let restart: RestartReason | undefined;
  if (results.size > 0 && !input.restarted) {
    const taken = registry.take(new Set(results.keys()));
    if (!taken) {
      restart = "no-live-process";
    } else if (!taken.complete) {
      taken.parked.session.stop();
      restart = "incomplete-results";
    } else if (taken.parked.signature !== request.signature) {
      taken.parked.session.stop();
      restart = "launch-changed";
    } else {
      // Putaran tool yang sama: kirim hasil ke handler MCP, `claude` melanjutkan di proses yang sama.
      const delivered = new Map<string, ClaudeToolResult>();
      for (const id of taken.parked.waiting) {
        delivered.set(id, toClaudeToolResult(results.get(id)!.output));
      }
      registry.stats.continuations += 1;
      taken.parked.session.resume(delivered);
      input.onSession(taken.parked.session);
      return { session: taken.parked.session };
    }
    if (taken) registry.stats.restarts += 1;
    dependencies.logger?.info("Claude Agent rebuilding process from transcript", {
      model: input.modelId,
      reason: restart,
    });
  }
  // Request segar untuk sesi ini membatalkan putaran tool yang tertinggal.
  if (request.sessionKey) registry.stopSessionKey(request.sessionKey);
  // Tool yang sudah ada di riwayat padahal hasilnya bukan ekor prompt telah ditutup ZCode (dibatalkan,
  // gagal, atau giliran berikutnya sudah berjalan); prosesnya tidak akan pernah dilanjutkan, jadi
  // ditutup sekarang. Batal giliran tidak sampai ke model (sinyalnya dilepas saat langkah selesai),
  // jadi tanpa ini proses induk yang menunggu tool/subagent hidup sampai TTL (C3).
  if (results.size === 0) registry.stopAnswered(toolCallIdsInHistory(request.conversation));
  const resumed = await input.checkpoints?.claim(request.conversation);
  const session = await startSession({ ...input, resumed });
  registry.stats.starts += 1;
  if (resumed) registry.stats.resumes += 1;
  input.onSession(session);
  return { session, ...(restart ? { restart } : {}), ...(resumed ? { resumed } : {}) };
}

async function startSession(input: {
  readonly request: PreparedRequest;
  readonly dependencies: ClaudeAgentModelDependencies;
  readonly modelId: string;
  readonly sdk: ClaudeAgentSdkSurface;
  readonly resumed?: ClaimedCheckpoint;
}): Promise<ClaudeAgentSession> {
  const { request, dependencies, sdk, resumed } = input;
  const executable = await resolveExecutable(dependencies);
  const abort = new AbortController();
  const pending = new PendingToolCalls();
  let session: ClaudeAgentSession | undefined;
  const options: ClaudeAgentQueryOptions = {
    pathToClaudeCodeExecutable: executable,
    env: buildClaudeAgentEnv(dependencies.env ?? process.env),
    cwd: dependencies.cwd ?? tmpdir(),
    model: input.modelId,
    // Tanpa `snapshot: false` sesi yang dilanjutkan memakai system prompt lama, padahal ZCode bisa mengubahnya
    // (mode, instruksi proyek).
    systemPrompt: { type: "custom", prompt: request.system, snapshot: false },
    settingSources: [],
    settings: { disableAllHooks: true },
    settingsDelivery: "initialize",
    strictMcpConfig: true,
    skills: [],
    // Tool bawaan Claude mati; hanya tool ZCode (server MCP di bawah) yang boleh dipakai, tanpa dialog izin
    // karena izin milik runtime ZCode. `dontAsk` menolak apa pun di luar `allowedTools`.
    tools: [],
    permissionMode: "dontAsk",
    allowedTools: request.tools.length > 0 ? [`${CLAUDE_AGENT_TOOL_PREFIX}*`] : [],
    // Sesi disimpan `claude` dan dilanjutkan giliran berikutnya: riwayat, termasuk hasil tool, terbaca dari
    // cache dan tidak dikirim ulang. Sesi yang sudah maju melewati titik itu dilanjutkan sebagai cabang.
    persistSession: request.persist,
    ...(resumed ? { resume: resumed.checkpoint.sessionId } : {}),
    ...(resumed?.checkpoint.advanced
      ? { resumeSessionAt: resumed.checkpoint.messageId, forkSession: true }
      : {}),
    // Tanpa judul, `claude` mengirim seluruh isi ke Haiku tanpa cache di tiap proses baru hanya untuk
    // membuat judul sesi; Fungu punya judul sendiri.
    title: "Fungu",
    includePartialMessages: true,
    verbatimPrompts: true,
    abortController: abort,
    ...(request.tools.length === 0 ? { maxTurns: 1 } : {}),
    ...(request.effort
      ? { effort: request.effort, thinking: { type: "adaptive", display: "summarized" } }
      : {}),
  };
  if (request.maxOutputTokens !== undefined) {
    options.env = { ...options.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(request.maxOutputTokens) };
  }
  if (request.tools.length > 0) {
    // Tool tidak bisa ditawarkan = request gagal; tidak pernah jatuh ke tool bawaan Claude (aturan 2).
    if (!sdk.createSdkMcpServer) {
      throw new Error("Claude Agent cannot offer ZCode tools: the SDK MCP server factory is unavailable");
    }
    options.mcpServers = {
      [CLAUDE_AGENT_MCP_SERVER_NAME]: createToolServer({
        createSdkMcpServer: sdk.createSdkMcpServer,
        tools: request.tools,
        pending,
        onProtocolError: (error) => session?.fail(error),
      }),
    };
  }
  session = new ClaudeAgentSession({
    query: sdk.query,
    options,
    content: buildContent(request.conversation, resumed?.start),
    pending,
    abort,
  });
  return session;
}

/** Catat biaya start dan pastikan server tool ZCode tersambung (tanpa itu request gagal). */
function observeInit(
  message: ClaudeAgentMessage,
  context: {
    readonly dependencies: ClaudeAgentModelDependencies;
    readonly registry: ClaudeAgentSessionRegistry;
    readonly session: ClaudeAgentSession;
    readonly restart?: RestartReason;
    readonly expectTools: boolean;
  },
): void {
  if (message.type !== "system" || message.subtype !== "init") return;
  const { dependencies, registry } = context;
  const startupMs = Date.now() - context.session.startedAt;
  registry.stats.lastStartupMs = startupMs;
  if (context.restart) registry.stats.lastRestartStartupMs = startupMs;
  dependencies.logger?.info("Claude Agent session initialized", {
    model: message.model,
    apiKeySource: message.apiKeySource,
    startupMs,
    ...(context.restart ? { restartReason: context.restart } : {}),
  });
  dependencies.onInit?.({ model: message.model, apiKeySource: message.apiKeySource });
  if (!context.expectTools) return;
  const connected = message.mcp_servers?.some(
    (server) => server.name === CLAUDE_AGENT_MCP_SERVER_NAME && server.status === "connected",
  );
  if (!connected) {
    throw new Error("Claude Agent could not connect to the ZCode tool server");
  }
}

// ------------------------------------------------------------
// doGenerate: kumpulkan stream
// ------------------------------------------------------------

async function collectStream(
  stream: ReadableStream<ClaudeAgentStreamPart>,
): Promise<LanguageModelV3GenerateResult> {
  const content: LanguageModelV3GenerateResult["content"] = [];
  const text = new Map<string, string>();
  const reasoning = new Map<string, string>();
  let warnings: LanguageModelV3Warning[] = [];
  let finish: Extract<ClaudeAgentStreamPart, { type: "finish" }> | undefined;
  let response: { id?: string; modelId?: string } | undefined;
  const reader = stream.getReader();
  try {
    while (true) {
      const { done, value: part } = await reader.read();
      if (done) break;
      switch (part.type) {
        case "stream-start":
          warnings = part.warnings;
          break;
        case "response-metadata":
          response = { id: part.id, modelId: part.modelId };
          break;
        case "text-start":
          text.set(part.id, "");
          break;
        case "text-delta":
          text.set(part.id, (text.get(part.id) ?? "") + part.delta);
          break;
        case "text-end":
          content.push({ type: "text", text: text.get(part.id) ?? "" });
          break;
        case "reasoning-start":
          reasoning.set(part.id, "");
          break;
        case "reasoning-delta":
          reasoning.set(part.id, (reasoning.get(part.id) ?? "") + part.delta);
          break;
        case "reasoning-end":
          content.push({
            type: "reasoning",
            text: reasoning.get(part.id) ?? "",
            // Penanda "tidak bisa diputar ulang" (convert-claude-stream.ts) ikut ke jalur generate.
            ...(part.providerMetadata ? { providerMetadata: part.providerMetadata } : {}),
          });
          break;
        case "tool-call":
          content.push({
            type: "tool-call",
            toolCallId: part.toolCallId,
            toolName: part.toolName,
            input: part.input,
          });
          break;
        case "error":
          throw part.error instanceof Error ? part.error : new Error(String(part.error));
        case "finish":
          finish = part;
          break;
        default:
          break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (!finish) throw new Error("Claude Agent stream ended without a finish part");
  return {
    content,
    finishReason: finish.finishReason,
    usage: finish.usage,
    warnings,
    ...(finish.providerMetadata ? { providerMetadata: finish.providerMetadata } : {}),
    ...(response ? { response } : {}),
  };
}
