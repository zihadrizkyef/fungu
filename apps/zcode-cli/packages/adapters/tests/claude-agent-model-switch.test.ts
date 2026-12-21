// C6 (docs/fungu/claude-sebagai-model.md): ganti model di tengah sesi, Claude Agent <-> provider lain
// dengan riwayat yang sama. Runtime ZCode ASLI (`AgentRuntime` + `AiSdkModelAdapter`, `projectRequestHistory`,
// `toAiSdkMessages`) menjalankan semua giliran; hanya `model` pada `streamText`/`generateText` diganti:
// Claude Agent -> model Claude Agent dengan `query()` tiruan, provider lain -> `MockLanguageModelV3` yang
// merekam prompt akhir yang akan dikirim ke API provider itu. Tanpa login, tanpa jaringan.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { generateText as aiGenerateText, streamText as aiStreamText } from "ai";
import { MockLanguageModelV3, convertArrayToReadableStream } from "ai/test";
import {
  InMemorySessionEventStore,
  SessionEventType,
  createModelId,
  createModelProviderId,
  createSessionId,
  type ModelInputMessage,
  type ModelSelection,
} from "@zcode/contracts";
import {
  createRegistryModelConfig,
  createRegistryProviderConfig,
  parseModelConfig,
  parseProviderConfig,
} from "@zcode/provider";
import { createSqliteSessionStore } from "../src/storage/session-store/sqlite-session-store.js";
import { AiSdkModelAdapter } from "../src/model/runner.js";
import type { AiSdkModelRuntime } from "../src/model/runner.js";
import {
  ClaudeAgentLanguageModel,
  ClaudeAgentSessionRegistry,
  type LanguageModelV3CallOptions,
  type LanguageModelV3StreamPart,
} from "../src/model/claude-agent/index.js";
import { AgentRuntime } from "../../core/src/runtime.js";
import { createTestModelProperties } from "./test-model-format.js";
import { removeNonReplayableReasoning } from "../src/model/reasoning-history-normalization.js";
import {
  buildFreshContent,
  toClaudeToolResult,
} from "../src/model/claude-agent/convert-to-claude-prompt.js";
import {
  FakeClaude,
  fakeDependencies,
  initMessage,
  resultSuccess,
  textReply,
  thinkingReply,
  toolUseReply,
  type FakeRun,
  type FakeScript,
} from "./claude-agent-fakes.js";

const CLAUDE_PROVIDER = "claude-agent";
const ANTHROPIC_PROVIDER = "anthropic-direct";
const GLM_PROVIDER = "glm-compatible";

const selection = (providerId: string, modelId: string): ModelSelection => ({
  providerId: createModelProviderId(providerId),
  modelId: createModelId(modelId),
  options: { reasoningLevel: "disabled" },
});
const CLAUDE = selection(CLAUDE_PROVIDER, "claude-sonnet-5-5");
const ANTHROPIC = selection(ANTHROPIC_PROVIDER, "claude-opus-5");
const GLM = selection(GLM_PROVIDER, "glm-5.3");

// ------------------------------------------------------------
// Model tiruan untuk provider selain Claude Agent
// ------------------------------------------------------------

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
type StreamPart = LanguageModelV3StreamPart;
const finish = (unified: "stop" | "tool-calls", raw: string): StreamPart => ({
  type: "finish",
  finishReason: { unified, raw },
  usage: USAGE,
});

interface ReasoningSpec {
  readonly text: string;
  readonly metadata?: Record<string, Record<string, string>>;
}

function replyParts(id: string, text: string, reasoning?: ReasoningSpec): StreamPart[] {
  return [
    { type: "stream-start", warnings: [] },
    ...(reasoning
      ? ([
          { type: "reasoning-start", id: `${id}-r`, providerMetadata: reasoning.metadata },
          { type: "reasoning-delta", id: `${id}-r`, delta: reasoning.text },
          { type: "reasoning-end", id: `${id}-r`, providerMetadata: reasoning.metadata },
        ] as StreamPart[])
      : []),
    { type: "text-start", id },
    { type: "text-delta", id, delta: text },
    { type: "text-end", id },
    finish("stop", "stop"),
  ];
}

function toolCallParts(
  toolCallId: string,
  toolName: string,
  input: unknown,
  reasoning?: ReasoningSpec,
): StreamPart[] {
  return [
    { type: "stream-start", warnings: [] },
    ...(reasoning
      ? ([
          { type: "reasoning-start", id: `${toolCallId}-r`, providerMetadata: reasoning.metadata },
          { type: "reasoning-delta", id: `${toolCallId}-r`, delta: reasoning.text },
          { type: "reasoning-end", id: `${toolCallId}-r`, providerMetadata: reasoning.metadata },
        ] as StreamPart[])
      : []),
    { type: "tool-call", toolCallId, toolName, input: JSON.stringify(input) },
    finish("tool-calls", "tool_calls"),
  ];
}

function generateResultOf(parts: StreamPart[]) {
  const content: Array<
    | { type: "text"; text: string }
    | { type: "reasoning"; text: string; providerMetadata?: Record<string, Record<string, string>> }
    | { type: "tool-call"; toolCallId: string; toolName: string; input: string }
  > = [];
  const text = new Map<string, string>();
  const reasoning = new Map<string, string>();
  let finishPart: Extract<StreamPart, { type: "finish" }> | undefined;
  for (const part of parts) {
    if (part.type === "text-start") text.set(part.id, "");
    else if (part.type === "text-delta") text.set(part.id, (text.get(part.id) ?? "") + part.delta);
    else if (part.type === "text-end") content.push({ type: "text", text: text.get(part.id) ?? "" });
    else if (part.type === "reasoning-start") reasoning.set(part.id, "");
    else if (part.type === "reasoning-delta") {
      reasoning.set(part.id, (reasoning.get(part.id) ?? "") + part.delta);
    } else if (part.type === "reasoning-end") {
      content.push({
        type: "reasoning",
        text: reasoning.get(part.id) ?? "",
        ...(part.providerMetadata ? { providerMetadata: part.providerMetadata as never } : {}),
      });
    } else if (part.type === "tool-call") {
      content.push({
        type: "tool-call",
        toolCallId: part.toolCallId,
        toolName: part.toolName,
        input: part.input,
      });
    } else if (part.type === "finish") finishPart = part;
  }
  if (!finishPart) throw new Error("script without finish");
  return {
    content,
    finishReason: finishPart.finishReason,
    usage: finishPart.usage,
    warnings: [],
  };
}

/** Provider tiruan: merekam prompt akhir tiap panggilan dan memutar skrip jawaban berurutan. */
class ScriptedProvider {
  readonly prompts: LanguageModelV3CallOptions["prompt"][] = [];
  private readonly queue: StreamPart[][] = [];
  readonly model: MockLanguageModelV3;

  constructor(provider: string) {
    this.model = new MockLanguageModelV3({
      provider,
      modelId: provider,
      doStream: async (options) => {
        this.prompts.push(options.prompt);
        const parts = this.queue.shift() ?? replyParts("fallback", "ok");
        return { stream: convertArrayToReadableStream(parts) };
      },
      // Jalur non-stream (judul, compact, verifier saat `modelStreaming: "off"`): skrip yang sama jadi satu hasil.
      doGenerate: async (options) => {
        this.prompts.push(options.prompt);
        const parts = this.queue.shift() ?? replyParts("fallback", "ok");
        return generateResultOf(parts);
      },
    });
  }

  script(...steps: StreamPart[][]): void {
    this.queue.push(...steps);
  }

  get last(): LanguageModelV3CallOptions["prompt"] {
    const prompt = this.prompts.at(-1);
    if (!prompt) throw new Error("provider never called");
    return prompt;
  }
}

// ------------------------------------------------------------
// Rangkaian: runtime ZCode asli dengan tiga provider
// ------------------------------------------------------------

type Harness = Awaited<ReturnType<typeof createHarness>>;

const TODOS = [{ content: "ship C6", status: "pending", priority: "high" }];

async function createHarness(options: {
  claudeScripts: FakeScript[];
  modelStreaming?: "on" | "off";
  compact?: boolean;
  /** Default true (fixture lama). Produksi: `claudeAgentProvider.ts` menetapkan false, konteks awal ZCode jadi pesan user. */
  midConversationSystem?: boolean;
}) {
  const root = await mkdtemp(join(tmpdir(), "zcode-claude-agent-switch-"));
  const store = await createSqliteSessionStore({ dbPath: join(root, "session.sqlite") });
  const fake = new FakeClaude(options.claudeScripts);
  const sessions = new ClaudeAgentSessionRegistry();
  const anthropic = new ScriptedProvider("anthropic.messages");
  const glm = new ScriptedProvider("glm.chat");
  const modelFor = (model: unknown) => {
    const { provider, modelId } = model as { provider: string; modelId: string };
    if (provider === CLAUDE_PROVIDER) {
      return new ClaudeAgentLanguageModel(modelId, fakeDependencies(fake, { sessions }));
    }
    return provider.startsWith("anthropic") ? anthropic.model : glm.model;
  };
  const hooks: AiSdkModelRuntime = {
    generateText: (opts) => aiGenerateText({ ...opts, model: modelFor(opts.model) }),
    streamText: (opts) => aiStreamText({ ...opts, model: modelFor(opts.model) }),
  };
  const configFor = (api: "anthropic-messages" | "openai-chat-completions") => {
    const provider = createRegistryProviderConfig(
      parseProviderConfig({
        group: "standard-personal",
        access: { type: "api-key", apiKey: "unused" },
        api: { type: api, baseUrl: "https://provider.invalid/v1" },
      }),
    );
    if (!provider.ok) throw new Error("Invalid provider fixture");
    return provider.config;
  };
  const providerConfigs = new Map([
    [CLAUDE_PROVIDER, configFor("anthropic-messages")],
    [ANTHROPIC_PROVIDER, configFor("anthropic-messages")],
    [GLM_PROVIDER, configFor("openai-chat-completions")],
  ]);
  const modelConfig = createRegistryModelConfig(
    parseModelConfig({
      enabled: true,
      properties: createTestModelProperties(
        {},
        { supportsMidConversationSystem: options.midConversationSystem ?? true },
      ),
      optionSpecs: {
        reasoningLevel: { values: ["disabled"], map: "{}" },
        maxOutputTokens: { max: 32_000, map: '{"max_tokens": maxOutputTokens}' },
      },
    }),
  );
  if (!modelConfig.ok) throw new Error("Invalid model fixture");
  const adapter = new AiSdkModelAdapter({ env: {}, retry: { maxAttempts: 1 }, runtime: hooks });
  const events = new InMemorySessionEventStore({ retention: "unbounded" });
  const sessionId = createSessionId(`claude-agent-switch-${Math.random().toString(36).slice(2, 8)}`);
  const runtime = new AgentRuntime(
    sessionId,
    {
      mode: "yolo",
      modelStreaming: options.modelStreaming ?? "on",
      workingDirectory: root,
      modelSelection: CLAUDE,
      memory: { enabled: false },
      compact: { enabled: options.compact ?? false },
      titleGeneration: { enabled: false },
    },
    {
      sessionStore: store,
      eventStore: events,
      modelFactory: ({ selection: chosen }) =>
        adapter.createModel({
          providerId: chosen.providerId,
          modelId: chosen.modelId,
          providerConfig: providerConfigs.get(chosen.providerId.toString())!,
          modelConfig: modelConfig.config,
          options: { maxOutputTokens: 32_000, ...chosen.options },
        }),
    },
  );
  runtime.setSessionModelSelection(CLAUDE);
  return {
    runtime,
    fake,
    sessions,
    anthropic,
    glm,
    events,
    sessionId,
    /** Pindah model seperti `switchModelConfig` (berlaku untuk giliran berikutnya). */
    use(next: ModelSelection) {
      runtime.setSessionModelSelection(next);
    },
    async turn(input: string) {
      const before = (await events.getEvents(sessionId)).length;
      await runtime.executeTurn(input);
      return (await events.getEvents(sessionId)).slice(before);
    },
    async close() {
      runtime.beginShutdown();
      sessions.stopAll();
      store.close();
      await rm(root, { recursive: true, force: true });
    },
  };
}

async function withHarness(
  options: Parameters<typeof createHarness>[0],
  body: (harness: Harness) => Promise<void>,
): Promise<void> {
  const harness = await createHarness(options);
  try {
    await body(harness);
  } finally {
    await harness.close();
  }
}

// ------------------------------------------------------------
// Pembantu pemeriksaan prompt
// ------------------------------------------------------------

type Prompt = LanguageModelV3CallOptions["prompt"];

const assistantParts = (prompt: Prompt) =>
  prompt.flatMap((message) => (message.role === "assistant" ? message.content : []));

/** Semua `providerOptions` di prompt (pesan dan bagian-bagiannya): metadata khusus provider yang ikut terkirim. */
function providerOptionKeys(prompt: Prompt): Set<string> {
  const keys = new Set<string>();
  const visit = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (record.providerOptions && typeof record.providerOptions === "object") {
      for (const key of Object.keys(record.providerOptions)) keys.add(key);
    }
    for (const child of Object.values(record)) visit(child);
  };
  visit(prompt);
  return keys;
}

/** Seluruh prompt sebagai JSON: dipakai membuktikan sebuah metadata/teks tidak ikut terkirim. */
const wire = (prompt: Prompt) => JSON.stringify(prompt);

const firstText = (content: FakeRun["firstContent"]) =>
  (content as Array<{ type: string; text?: string }>)
    .map((block) => (block.type === "text" ? (block.text ?? "") : `<${block.type}>`))
    .join("\n");

/** Skrip Claude: satu langkah tool TodoWrite lalu jawaban dengan thinking. */
const claudeTodoTurn =
  (callId: string, thinking: string, answer: string): FakeScript =>
  async function* (run) {
    yield initMessage(["mcp__fungu__TodoWrite"]);
    yield* toolUseReply(`msg_${callId}_1`, [
      { toolUseId: callId, mcpName: "mcp__fungu__TodoWrite", input: { todos: TODOS } },
    ]);
    await run.callTool("TodoWrite", { todos: TODOS }, callId);
    yield* thinkingReply(`msg_${callId}_2`, thinking, answer);
    yield resultSuccess(answer);
  };

const claudeTextTurn =
  (thinking: string, answer: string): FakeScript =>
  async function* () {
    yield initMessage(["mcp__fungu__TodoWrite"]);
    yield* thinkingReply("msg_text", thinking, answer);
    yield resultSuccess(answer);
  };

// ------------------------------------------------------------
// Tes
// ------------------------------------------------------------

describe("C6: ganti model di tengah sesi (Claude Agent <-> provider lain)", () => {
  it("Claude -> Anthropic -> GLM -> Claude: riwayat tetap valid dan tanpa metadata/reasoning yang bocor", async () => {
    await withHarness(
      {
        claudeScripts: [
          claudeTodoTurn("toolu_claude_1", "CLAUDE-THINKING-ONE", "Claude saved the list."),
          claudeTextTurn("CLAUDE-THINKING-TWO", "Claude read the whole history."),
        ],
      },
      async (h) => {
        // 1. Giliran Claude Agent: tool ZCode + thinking.
        const claudeEvents = await h.turn("write a todo list");
        expect(claudeEvents.map((event) => event.type)).toContain(SessionEventType.TurnComplete);
        expect(h.fake.runs).toHaveLength(1);

        // 2. Ganti ke provider Anthropic. Riwayat Claude Agent (tool-call/result + reasoning) harus lolos
        // serializer Anthropic: thinking Claude tidak boleh terkirim (signature kosong akan ditolak server).
        h.use(ANTHROPIC);
        h.anthropic.script(
          toolCallParts("toolu_anthropic_1", "TodoWrite", { todos: TODOS }, {
            text: "ANTHROPIC-THINKING",
            metadata: { anthropic: { signature: "sig-anthropic-1" } },
          }),
          replyParts("anthropic_answer", "Anthropic continued the list."),
        );
        await h.turn("add one more item");
        const toAnthropic = h.anthropic.prompts[0]!;
        const sent = wire(toAnthropic);
        expect(sent).not.toContain("CLAUDE-THINKING");
        expect(providerOptionKeys(toAnthropic)).not.toContain(CLAUDE_PROVIDER);
        expect(assistantParts(toAnthropic).filter((part) => part.type === "reasoning")).toEqual([]);
        // Tool-call dan hasilnya dari Claude tetap berpasangan (id sama) dan teks jawabannya ikut.
        const claudeCall = assistantParts(toAnthropic).find(
          (part) => part.type === "tool-call" && part.toolCallId === "toolu_claude_1",
        );
        expect(claudeCall).toMatchObject({ toolName: "TodoWrite" });
        expect(
          toAnthropic.some(
            (message) =>
              message.role === "tool" &&
              message.content.some(
                (part) => part.type === "tool-result" && part.toolCallId === "toolu_claude_1",
              ),
          ),
        ).toBe(true);
        expect(sent).toContain("Claude saved the list.");

        // 3. Ganti ke GLM (openai-compatible). Reasoning bertanda tangan milik Anthropic juga tak boleh bocor ke sana.
        h.use(GLM);
        h.glm.script(
          toolCallParts("call_glm_1", "TodoWrite", { todos: TODOS }, { text: "GLM-THINKING" }),
          replyParts("glm_answer", "GLM finished the list."),
        );
        await h.turn("now finish it");
        const toGlm = wire(h.glm.prompts[0]!);
        expect(toGlm).not.toContain("CLAUDE-THINKING");
        // Tanda tangan thinking Anthropic tetap ada di providerOptions `anthropic` pada reasoning (perilaku lama
        // untuk provider openai-compatible); serializer provider itu tidak membaca namespace tersebut.
        expect(providerOptionKeys(h.glm.prompts[0]!)).not.toContain(CLAUDE_PROVIDER);
        expect(toGlm).toContain("toolu_claude_1");
        expect(toGlm).toContain("toolu_anthropic_1");

        // 4. Kembali ke Claude Agent: riwayat buatan Anthropic dan GLM (tool-call/result, reasoning bertanda
        // tangan, teks) diubah menjadi transkrip; proses `claude` baru dibangun, tanpa error.
        h.use(CLAUDE);
        await h.turn("summarize everything so far");
        expect(h.fake.runs).toHaveLength(2);
        const rebuilt = firstText(h.fake.runs[1]!.firstContent);
        expect(rebuilt).toContain("[assistant called tool TodoWrite (id toolu_claude_1)]");
        expect(rebuilt).toContain("[assistant called tool TodoWrite (id toolu_anthropic_1)]");
        expect(rebuilt).toContain("[assistant called tool TodoWrite (id call_glm_1)]");
        expect(rebuilt).toContain("[tool result for TodoWrite (id call_glm_1)]");
        expect(rebuilt).toContain("Anthropic continued the list.");
        expect(rebuilt).toContain("GLM finished the list.");
        expect(rebuilt).toContain("summarize everything so far");
        // Reasoning dari siapa pun (Claude sendiri, Anthropic bertanda tangan, GLM) tidak diputar ulang.
        for (const secret of [
          "CLAUDE-THINKING",
          "ANTHROPIC-THINKING",
          "GLM-THINKING",
          "sig-anthropic-1",
        ]) {
          expect(rebuilt).not.toContain(secret);
        }
        // Tidak ada proses yang tertinggal.
        expect(h.sessions.size).toBe(0);
      },
    );
  }, 60_000);

  it("ganti berulang A-B-A-B: tiap giliran valid, tanpa proses tertinggal, reasoning Anthropic sendiri tetap utuh", async () => {
    await withHarness(
      {
        claudeScripts: [
          claudeTextTurn("CLAUDE-T1", "claude answer 1"),
          claudeTextTurn("CLAUDE-T2", "claude answer 2"),
          claudeTextTurn("CLAUDE-T3", "claude answer 3"),
        ],
      },
      async (h) => {
        await h.turn("turn one");
        h.use(ANTHROPIC);
        h.anthropic.script(
          replyParts("a1", "anthropic answer 1", {
            text: "ANTHROPIC-T",
            metadata: { anthropic: { signature: "sig-own" } },
          }),
          replyParts("a2", "anthropic answer 2"),
        );
        await h.turn("turn two");
        h.use(CLAUDE);
        await h.turn("turn three");
        h.use(ANTHROPIC);
        await h.turn("turn four");
        h.use(CLAUDE);
        await h.turn("turn five");
        h.use(ANTHROPIC);
        await h.turn("turn six");

        expect(h.fake.runs).toHaveLength(3);
        expect(h.anthropic.prompts).toHaveLength(3);
        // Setiap proses `claude` baru memuat seluruh riwayat sebelumnya sebagai transkrip.
        expect(firstText(h.fake.runs[2]!.firstContent)).toContain("anthropic answer 1");
        expect(firstText(h.fake.runs[2]!.firstContent)).toContain("claude answer 2");
        // Giliran Anthropic terakhir: thinking Claude hilang di semua giliran; thinking Anthropic sendiri
        // (bertanda tangan, model sama) tetap dikirim dengan tanda tangan aslinya.
        const lastSent = wire(h.anthropic.last);
        expect(lastSent).not.toContain("CLAUDE-T");
        expect(lastSent).toContain("sig-own");
        expect(lastSent).not.toContain('"signature":""');
        expect(h.sessions.size).toBe(0);
        expect(h.sessions.stats).toMatchObject({ starts: 3, restarts: 0 });
      },
    );
  }, 60_000);

  it.each(["on", "off"] as const)(
    "compaction (modelStreaming %s): berjalan dengan model Claude Agent aktif dan riwayat hasilnya dipakai setelah ganti model",
    async (modelStreaming) => {
      const summaryScript: FakeScript = async function* (run) {
        // ZCode menawarkan tool tetap pada request compaction (menjaga prefiks cache) dan meminta teks saja
        // lewat prompt; model Claude Agent meneruskannya apa adanya.
        expect(firstText(run.firstContent)).toContain("Respond with TEXT ONLY");
        yield initMessage(["mcp__fungu__TodoWrite"]);
        yield* textReply(
          "msg_summary",
          "<analysis>scratch</analysis><summary>COMPACT-SUMMARY-MARKER: user wanted a todo list.</summary>",
        );
        yield resultSuccess("summary");
      };
      await withHarness(
        {
          modelStreaming,
          compact: true,
          claudeScripts: [
            claudeTextTurn("T1", "claude answer 1"),
            claudeTextTurn("T2", "claude answer 2"),
            summaryScript,
            claudeTextTurn("T4", "claude answer 4"),
          ],
        },
        async (h) => {
          await h.turn("first request");
          await h.turn("second request");
          const compactEvents = await h.turn("/compact");
          const compact = compactEvents.map((event) => event.type);
          expect(compact).toContain(SessionEventType.CompactCompleted);
          expect(compact).not.toContain(SessionEventType.TurnError);
          // Request compaction sampai ke proses `claude` sebagai transkrip riwayat sebelumnya.
          const compactRun = h.fake.runs[2]!;
          expect(firstText(compactRun.firstContent)).toContain("first request");
          expect(firstText(compactRun.firstContent)).toContain("claude answer 2");

          // Ganti ke GLM setelah compaction: yang dikirim adalah ringkasan, bukan riwayat lama.
          h.use(GLM);
          h.glm.script(replyParts("glm_after", "glm after compact"));
          await h.turn("what now?");
          const toGlm = wire(h.glm.prompts[0]!);
          expect(toGlm).toContain("COMPACT-SUMMARY-MARKER");
          expect(toGlm).not.toContain("claude answer 1");

          // Kembali ke Claude: transkrip memuat ringkasan dan jawaban GLM.
          h.use(CLAUDE);
          await h.turn("and back");
          const rebuilt = firstText(h.fake.runs[3]!.firstContent);
          expect(rebuilt).toContain("COMPACT-SUMMARY-MARKER");
          expect(rebuilt).toContain("glm after compact");
          expect(rebuilt).not.toContain("claude answer 1");
          expect(h.sessions.size).toBe(0);
        },
      );
    },
    60_000,
  );
});

// ------------------------------------------------------------
// Tingkat model: sesi basi, reasoning, lampiran
// ------------------------------------------------------------

const READ_SCHEMA = {
  type: "object",
  properties: { path: { type: "string" } },
  required: ["path"],
  additionalProperties: false,
} as const;
const readTool = {
  type: "function",
  name: "read_file",
  description: "Read",
  inputSchema: READ_SCHEMA,
} as const;
const user = (text: string) => ({ role: "user", content: [{ type: "text", text }] }) as Prompt[number];
const readCall = {
  role: "assistant",
  content: [
    { type: "tool-call", toolCallId: "toolu_1", toolName: "read_file", input: { path: "a.txt" } },
  ],
} as Prompt[number];
const readResult = {
  role: "tool",
  content: [
    {
      type: "tool-result",
      toolCallId: "toolu_1",
      toolName: "read_file",
      output: { type: "text", value: "hello" },
    },
  ],
} as Prompt[number];

const readRound: FakeScript = async function* (run) {
  yield initMessage(["mcp__fungu__read_file"]);
  yield* toolUseReply("msg_1", [
    { toolUseId: "toolu_1", mcpName: "mcp__fungu__read_file", input: { path: "a.txt" } },
  ]);
  await run.callTool("read_file", { path: "a.txt" }, "toolu_1");
  yield* textReply("msg_2", "done");
  yield resultSuccess("done");
};

async function drain(stream: ReadableStream<LanguageModelV3StreamPart>) {
  const parts: LanguageModelV3StreamPart[] = [];
  const reader = stream.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) return parts;
    parts.push(value);
  }
}

describe("C6: proses hidup tidak dipakai ulang bila model atau tool berubah", () => {
  it("ganti model saat putaran tool diparkir: proses lama dimatikan, proses baru memakai model baru", async () => {
    const fake = new FakeClaude([readRound, claudeTextTurn("t", "from the new model")]);
    const sessions = new ClaudeAgentSessionRegistry();
    const first = new ClaudeAgentLanguageModel("claude-model-a", fakeDependencies(fake, { sessions }));
    const second = new ClaudeAgentLanguageModel("claude-model-b", fakeDependencies(fake, { sessions }));
    await drain((await first.doStream({ prompt: [user("go")], tools: [readTool] })).stream);
    expect(sessions.size).toBe(1);

    // Hasil tool yang sama datang, tetapi lewat model lain: tanda tangan peluncuran berbeda.
    const parts = await drain(
      (
        await second.doStream({
          prompt: [user("go"), readCall, readResult],
          tools: [readTool],
        })
      ).stream,
    );
    await fake.runs[0]!.closed;
    expect(fake.runs).toHaveLength(2);
    expect(fake.runs[1]!.options.model).toBe("claude-model-b");
    expect(sessions.stats).toMatchObject({ starts: 2, restarts: 1, continuations: 0 });
    expect(sessions.size).toBe(0);
    expect(parts.some((part) => part.type === "text-delta")).toBe(true);
    // Proses baru dibangun dari transkrip, bukan menumpang riwayat proses lama.
    expect(firstText(fake.runs[1]!.firstContent)).toContain("[tool result for read_file (id toolu_1)]");
  });

  it("daftar tool berubah di antara dua langkah: proses diparkir tidak dipakai", async () => {
    const fake = new FakeClaude([readRound, claudeTextTurn("t", "after tool change")]);
    const sessions = new ClaudeAgentSessionRegistry();
    const model = new ClaudeAgentLanguageModel("claude-model-a", fakeDependencies(fake, { sessions }));
    await drain((await model.doStream({ prompt: [user("go")], tools: [readTool] })).stream);
    const extraTool = { ...readTool, name: "write_file" } as const;
    await drain(
      (
        await model.doStream({
          prompt: [user("go"), readCall, readResult],
          tools: [readTool, extraTool],
        })
      ).stream,
    );
    await fake.runs[0]!.closed;
    expect(sessions.stats).toMatchObject({ restarts: 1, continuations: 0 });
    expect([...fake.runs[1]!.tools.keys()].sort()).toEqual(["read_file", "write_file"]);
  });

  it("riwayat provider lain yang berakhir di hasil tool (id asing) membangun proses baru tanpa error", async () => {
    const fake = new FakeClaude([claudeTextTurn("t", "continued from foreign tool result")]);
    const sessions = new ClaudeAgentSessionRegistry();
    const model = new ClaudeAgentLanguageModel("claude-model-a", fakeDependencies(fake, { sessions }));
    const foreignCall = {
      role: "assistant",
      content: [
        {
          type: "reasoning",
          text: "foreign thinking",
          providerOptions: { anthropic: { signature: "sig-x" } },
        },
        { type: "tool-call", toolCallId: "call_foreign", toolName: "read_file", input: { path: "b.txt" } },
      ],
    } as Prompt[number];
    const foreignResult = {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: "call_foreign",
          toolName: "read_file",
          output: { type: "text", value: "foreign contents" },
        },
      ],
    } as Prompt[number];
    const parts = await drain(
      (await model.doStream({ prompt: [user("go"), foreignCall, foreignResult], tools: [readTool] })).stream,
    );
    expect(parts.some((part) => part.type === "error")).toBe(false);
    const text = firstText(fake.runs[0]!.firstContent);
    expect(text).toContain("[assistant called tool read_file (id call_foreign)]");
    expect(text).toContain("foreign contents");
    expect(text).toContain("Continue from the transcript above.");
    expect(text).not.toContain("foreign thinking");
    expect(sessions.stats).toMatchObject({ starts: 1, restarts: 0 });
  });
});

describe("C6: reasoning", () => {
  it("stream dan doGenerate menandai reasoning Claude Agent sebagai tidak bisa diputar ulang", async () => {
    const fake = new FakeClaude([
      claudeTextTurn("my private thoughts", "answer"),
      claudeTextTurn("more thoughts", "answer 2"),
    ]);
    const model = new ClaudeAgentLanguageModel("claude-model-a", fakeDependencies(fake));
    const parts = await drain((await model.doStream({ prompt: [user("hi")] })).stream);
    const marked = { [CLAUDE_PROVIDER]: { replayable: false } };
    expect(parts.find((part) => part.type === "reasoning-start")).toMatchObject({
      providerMetadata: marked,
    });
    expect(parts.find((part) => part.type === "reasoning-end")).toMatchObject({
      providerMetadata: marked,
    });

    const generated = await model.doGenerate({ prompt: [user("hi again")] });
    expect(generated.content.find((part) => part.type === "reasoning")).toMatchObject({
      text: "more thoughts",
      providerMetadata: marked,
    });
  });

  it("removeNonReplayableReasoning membuang reasoning bertanda saja dan menjaga struktur pesan", () => {
    const marked = { "claude-agent": { replayable: false } };
    const messages = [
      { role: "user", content: "q" },
      {
        role: "assistant",
        content: [
          { type: "reasoning", text: "claude thoughts", providerOptions: marked },
          { type: "reasoning", text: "signed", providerOptions: { anthropic: { signature: "sig" } } },
          { type: "text", text: "answer" },
        ],
      },
      {
        role: "assistant",
        content: [{ type: "reasoning", text: "only thoughts", providerOptions: marked }],
      },
      { role: "user", content: "next" },
    ] as unknown as ModelInputMessage[];
    const projected = removeNonReplayableReasoning(messages);
    expect(projected[1]).toMatchObject({
      content: [
        { type: "reasoning", text: "signed" },
        { type: "text", text: "answer" },
      ],
    });
    // Pesan yang hanya berisi reasoning bertanda diberi placeholder teks (bukan content kosong).
    expect(projected[2]).toMatchObject({ content: [{ type: "text", text: "[Thinking removed]" }] });
    // Tanpa penanda: objek yang sama dikembalikan.
    const clean = [messages[0]!, messages[3]!];
    expect(removeNonReplayableReasoning(clean)).toBe(clean);
  });
});

describe("C6: lampiran dan hasil tool non-teks diubah menjadi masukan Claude Agent", () => {
  const png = new Uint8Array([137, 80, 78, 71]);

  it("pesan user terakhir: gambar menjadi blok image; PDF/video/URL menjadi catatan teks", () => {
    const content = buildFreshContent([
      {
        role: "user",
        content: [
          { type: "text", text: "look" },
          { type: "file", mediaType: "image/png", data: png, filename: "shot.png" },
          { type: "file", mediaType: "application/pdf", data: new Uint8Array([1, 2]), filename: "spec.pdf" },
          { type: "file", mediaType: "video/mp4", data: new Uint8Array([3]) },
          { type: "file", mediaType: "image/jpeg", data: new URL("https://example.invalid/a.jpg") },
        ],
      },
    ] as Prompt);
    expect(content).toEqual([
      { type: "text", text: "look" },
      {
        type: "image",
        source: { type: "base64", media_type: "image/png", data: Buffer.from(png).toString("base64") },
      },
      { type: "text", text: "[attachment omitted: spec.pdf]" },
      { type: "text", text: "[attachment omitted: video/mp4]" },
      { type: "text", text: "[attachment omitted: image/jpeg]" },
    ]);
  });

  it("lampiran di riwayat lama tidak dikirim ulang (catatan di transkrip), hasil tool bermedia jadi teks", () => {
    const content = buildFreshContent([
      { role: "user", content: [{ type: "file", mediaType: "image/png", data: png, filename: "old.png" }] },
      {
        role: "assistant",
        content: [
          { type: "tool-call", toolCallId: "t1", toolName: "screenshot", input: {} },
          { type: "file", mediaType: "image/png", data: png },
        ],
      },
      {
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: "t1",
            toolName: "screenshot",
            output: {
              type: "content",
              value: [
                { type: "text", text: "captured" },
                { type: "image-data", data: "AAAA", mediaType: "image/png" },
                { type: "custom", providerOptions: { anthropic: { type: "tool-reference", toolName: "x" } } },
              ],
            },
          },
        ],
      },
      user("what did you see?"),
    ] as Prompt);
    const texts = (content as Array<{ text: string }>).map((block) => block.text);
    expect(texts[1]).toBe("[user]\n[attachment omitted: old.png]");
    // Rentetan assistant+tool satu blok; pesan user terakhir berlabel seperti saat ia menjadi riwayat.
    expect(texts[2]).toContain(
      "[tool result for screenshot (id t1)]\ncaptured\n[image-data omitted]\n[custom omitted]",
    );
    expect(texts.at(-1)).toBe("[user]\nwhat did you see?");
  });

  it("hasil tool yang dikembalikan ke Claude: teks dan gambar base64 diteruskan, sisanya jadi catatan", () => {
    expect(
      toClaudeToolResult({
        type: "content",
        value: [
          { type: "text", text: "ok" },
          { type: "image-data", data: "AAAA", mediaType: "image/png" },
          { type: "file-data", data: "BBBB", mediaType: "application/pdf", filename: "a.pdf" },
          { type: "file-url", url: "https://example.invalid/x" },
        ],
      } as never),
    ).toEqual({
      isError: false,
      content: [
        { type: "text", text: "ok" },
        { type: "image", data: "AAAA", mimeType: "image/png" },
        { type: "text", text: "[file-data omitted]" },
        { type: "text", text: "[file-url omitted]" },
      ],
    });
  });
});

// Run nyata (opsional): FUNGU_CLAUDE_AGENT_LIVE=1, butuh `claude` di PATH yang sudah login. Memakai kuota langganan.
// Riwayat buatan provider lain (tool-call/result, reasoning bertanda tangan) harus bisa dibaca Claude sungguhan.
describe.skipIf(process.env.FUNGU_CLAUDE_AGENT_LIVE !== "1")("C6 live: riwayat provider lain dibaca Claude asli", () => {
  it("menjawab dari tool result dan teks yang ditulis provider lain", { timeout: 180_000 }, async () => {
    const model = new ClaudeAgentLanguageModel(process.env.FUNGU_CLAUDE_AGENT_LIVE_MODEL ?? "haiku", {
      cwd: tmpdir(),
    });
    const result = await model.doGenerate({
      prompt: [
        { role: "system", content: "Answer briefly." },
        user("Read secret.txt and remember the code word."),
        {
          role: "assistant",
          content: [
            { type: "reasoning", text: "I should read the file.", providerOptions: { anthropic: { signature: "sig" } } },
            { type: "tool-call", toolCallId: "call_glm_1", toolName: "read_file", input: { path: "secret.txt" } },
          ],
        },
        {
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId: "call_glm_1",
              toolName: "read_file",
              output: { type: "text", value: "The code word is PERSIMMON." },
            },
          ],
        },
        { role: "assistant", content: [{ type: "text", text: "I read the file and noted the code word." }] },
        user("What was the code word? Reply with just the word."),
      ] as Prompt,
    });
    const text = result.content.map((part) => (part.type === "text" ? part.text : "")).join("");
    process.stdout.write(`[claude-agent-c6-live] finish=${JSON.stringify(result.finishReason)} text=${JSON.stringify(text)}\n`);
    expect(text.toLowerCase()).toContain("persimmon");
  });
});

describe("C8: cache prompt lintas giliran pengguna (runtime ZCode asli, konfigurasi produksi)", () => {
  const blockTexts = (run: FakeRun) =>
    (run.firstContent as Array<{ type: string; text?: string }>).map((block) =>
      block.type === "text" ? (block.text ?? "") : `<${block.type}>`,
    );

  it("tiap giliran pengguna baru diawali persis blok giliran sebelumnya; yang baru hanya balasan dan pesan user", async () => {
    await withHarness(
      {
        midConversationSystem: false,
        claudeScripts: [
          claudeTextTurn("t1", "answer one"),
          claudeTodoTurn("toolu_cache_1", "t2", "answer two with a tool"),
          claudeTextTurn("t3", "answer three"),
        ],
      },
      async (h) => {
        await h.turn("first question");
        await h.turn("write a todo list");
        await h.turn("third question");
        // Giliran 2 memakai satu proses untuk putaran tool (lanjutan), jadi proses baru ada di awal tiap giliran: 0, 1, 2.
        expect(h.fake.runs).toHaveLength(3);
        const [first, second, third] = h.fake.runs.map(blockTexts) as [string[], string[], string[]];
        // Konteks awal ZCode (Environment, daftar agent/skill, tanggal) ikut sebagai blok sendiri-sendiri, bukan blob.
        expect(first.length).toBeGreaterThan(2);
        expect(first[0]).toContain("The conversation so far follows");
        expect(first.at(-1)).toMatch(/^\[user\]\n/);
        // Prefiks identik byte per byte (inilah syarat cache hit), lalu hanya tambahan di ekor.
        expect(second.slice(0, first.length)).toEqual(first);
        expect(third.slice(0, second.length)).toEqual(second);
        // Giliran 2 menambah: rentetan assistant (satu blok) + pesan user baru (dan paling banyak lampiran giliran).
        const added = second.slice(first.length);
        expect(added[0]).toContain("[assistant]\nanswer one");
        expect(added.join("\n")).toContain("[user]\nwrite a todo list");
        // Giliran 3: balasan + tool call + hasilnya menjadi SATU blok assistant+tool.
        const addedThird = third.slice(second.length);
        const toolRun = addedThird.find((text) => text.includes("[assistant called tool TodoWrite"));
        expect(toolRun).toBeDefined();
        expect(toolRun).toContain("[tool result for TodoWrite");
        expect(toolRun).toContain("[assistant]\nanswer two with a tool");
        expect(addedThird.join("\n")).toContain("[user]\nthird question");
        // System tetap sama antar giliran (bukan bagian yang berubah-ubah).
        const systems = h.fake.runs.map((run) => run.options.systemPrompt);
        expect(new Set(systems).size).toBe(1);
      },
    );
  });
});
