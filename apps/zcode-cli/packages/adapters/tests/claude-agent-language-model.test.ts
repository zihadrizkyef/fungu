// Probe C0 (docs/fungu/claude-sebagai-model.md): R1 dan R2. Sejak C2 tipe pesan resmi SDK dipakai;
// tiruan di sini hanya mengisi bidang yang dibaca model (dicast ke `ClaudeAgentMessage`).
// Tes C2 (tool, restart, klasifikasi error, doGenerate) ada di claude-agent-tools.test.ts.
// R1 (selalu jalan): LanguageModelV3 buatan kita lolos lewat `ai` v6 dan runner stream ZCode
//   (`AiSdkModelAdapter` -> `runStreamText` -> `ModelStreamEvent`) dengan `query` tiruan.
// R2 (hanya bila FUNGU_CLAUDE_AGENT_LIVE=1): run nyata ke `claude` yang sudah login, tanpa
//   ANTHROPIC_API_KEY, SDK dimuat lewat pemuat final (`loadClaudeAgentSdk`, keputusan C1).
//   Memakai kuota langganan, jadi tidak jalan otomatis.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import os from "node:os";
import { describe, expect, it } from "vitest";
import { streamText as aiStreamText } from "ai";
import type { ModelStreamEvent } from "@zcode/contracts";
import type { AiSdkModelRuntime } from "../src/model/runner.js";
import {
  ClaudeAgentLanguageModel,
  ClaudeAgentSessionRegistry,
  buildClaudeAgentEnv,
  createClaudeAgentLanguageModel,
  type LanguageModelV3CallOptions,
  type LanguageModelV3StreamPart,
  type ClaudeAgentMessage,
  type ClaudeAgentModelDependencies,
  type ClaudeAgentQuery,
  type ClaudeAgentQueryOptions,
} from "../src/model/claude-agent/index.js";
import { loadClaudeAgentSdk } from "../src/model/claude-agent/sdk-loader.js";
import { executeAdapterStreamText } from "./test-adapter-model.js";
import { TestAiSdkModelAdapter, TestProviderConfigFixture } from "./test-provider-config.js";

const PROVIDER_ID = "claude-agent-probe";
const MODEL_ID = "haiku";

/** Runtime ZCode asli (`ai.streamText`), hanya `model`-nya diganti model Claude Agent. */
function adapterFor(model: ReturnType<typeof createClaudeAgentLanguageModel>, maxAttempts = 1) {
  const runtime: AiSdkModelRuntime = {
    generateText: () => {
      throw new Error("probe hanya streaming");
    },
    streamText: (options) => aiStreamText({ ...options, model }),
  };
  return new TestAiSdkModelAdapter({
    registry: new TestProviderConfigFixture({
      providers: { [PROVIDER_ID]: { kind: "openai-compatible" } },
    }),
    runtime,
    retry: { maxAttempts, baseDelayMs: 0, maxDelayMs: 0, jitter: false },
  });
}

async function collect(
  adapter: TestAiSdkModelAdapter,
  text: string,
  abortSignal?: AbortSignal,
): Promise<ModelStreamEvent[]> {
  const events: ModelStreamEvent[] = [];
  for await (const event of executeAdapterStreamText(adapter, {
    providerId: PROVIDER_ID,
    modelId: MODEL_ID,
    messages: [{ role: "user", content: text }],
    ...(abortSignal ? { abortSignal } : {}),
  })) {
    events.push(event);
  }
  return events;
}

const USAGE = { input_tokens: 12, cache_read_input_tokens: 3, cache_creation_input_tokens: 0 };

function successMessages(): ClaudeAgentMessage[] {
  return asSdkMessages([
    { type: "system", subtype: "init", session_id: "s1", model: "claude-haiku", apiKeySource: "none" },
    {
      type: "stream_event",
      parent_tool_use_id: null,
      event: { type: "message_start", message: { id: "msg_1", model: "claude-haiku", usage: USAGE } },
    },
    {
      type: "stream_event",
      parent_tool_use_id: null,
      event: { type: "content_block_start", index: 0, content_block: { type: "thinking" } },
    },
    {
      type: "stream_event",
      parent_tool_use_id: null,
      event: { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "hmm" } },
    },
    { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_stop", index: 0 } },
    {
      type: "stream_event",
      parent_tool_use_id: null,
      event: { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    },
    {
      type: "stream_event",
      parent_tool_use_id: null,
      event: { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Hel" } },
    },
    {
      type: "stream_event",
      parent_tool_use_id: null,
      event: { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "lo" } },
    },
    { type: "stream_event", parent_tool_use_id: null, event: { type: "content_block_stop", index: 1 } },
    {
      type: "stream_event",
      parent_tool_use_id: null,
      event: { type: "message_delta", usage: { ...USAGE, output_tokens: 7 } },
    },
    { type: "stream_event", parent_tool_use_id: null, event: { type: "message_stop" } },
    { type: "result", subtype: "success", is_error: false, result: "Hello", stop_reason: "end_turn" },
  ]);
}

function asSdkMessages(messages: unknown[]): ClaudeAgentMessage[] {
  return messages as ClaudeAgentMessage[];
}

function fakeQuery(messages: ClaudeAgentMessage[], seen?: ClaudeAgentQueryOptions[]): ClaudeAgentQuery {
  return ({ options }) => {
    seen?.push(options);
    return {
      async *[Symbol.asyncIterator]() {
        for (const message of messages) yield message;
      },
    };
  };
}

function dependencies(query: ClaudeAgentQuery, extra: Partial<ClaudeAgentModelDependencies> = {}) {
  return { query, executable: "claude", cwd: os.tmpdir(), ...extra };
}

describe("R1: LanguageModelV3 Claude Agent lewat runner ai v6 milik ZCode", () => {
  it("menyatakan specificationVersion v3 yang diterima ai v6", () => {
    const model = createClaudeAgentLanguageModel(MODEL_ID, dependencies(fakeQuery([])));
    expect(model).toMatchObject({ specificationVersion: "v3", provider: "claude-agent" });
  });

  it("mengalirkan reasoning dan teks menjadi ModelStreamEvent dengan usage dan finish", async () => {
    const seen: ClaudeAgentQueryOptions[] = [];
    const model = createClaudeAgentLanguageModel(
      MODEL_ID,
      dependencies(fakeQuery(successMessages(), seen)),
    );
    const events = await collect(adapterFor(model), "Say hello");

    const text = events.flatMap((event) => (event.type === "text_delta" ? [event.text] : []));
    expect(text.join("")).toBe("Hello");
    expect(
      events.flatMap((event) => (event.type === "reasoning_delta" ? [event.text] : [])).join(""),
    ).toBe("hmm");
    const finish = events.at(-1);
    expect(finish).toMatchObject({ type: "finish", finishReason: "stop" });
    expect(finish).toMatchObject({ usage: { inputTokens: 15, outputTokens: 7 } });
    // Tanpa tool Claude Code, tanpa setting yang diwarisi, tanpa riwayat tersimpan.
    expect(seen[0]).toMatchObject({
      tools: [],
      settingSources: [],
      persistSession: false,
      permissionMode: "dontAsk",
      model: MODEL_ID,
    });
  });

  it("menjadikan hasil error sebagai kegagalan request (tidak dianggap jawaban)", async () => {
    const failure = asSdkMessages([
      {
        type: "result",
        subtype: "error_during_execution",
        is_error: true,
        errors: ["Not logged in"],
      },
    ]);
    const model = createClaudeAgentLanguageModel(MODEL_ID, dependencies(fakeQuery(failure)));
    const error = await collect(adapterFor(model), "hi").then(
      () => undefined,
      (caught: unknown) => caught,
    );
    // Runner ZCode membungkus kegagalan. Sejak C2 error terklasifikasi: kode `fungu.claude.*` sampai ke
    // konteks error ZCode sebagai `providerCode` (dibaca UI), tidak diulang otomatis, dan pesan
    // ramah menggantikan teks mentah Claude. Teks mentah tetap ada di `cause` milik error model
    // (diuji di claude-agent-tools.test.ts) dan di log.
    expect(error).toMatchObject({
      code: "model_request_failed",
      message: expect.stringContaining("not logged in"),
      context: { providerCode: "fungu.claude.loginRequired", retryable: false },
      cause: { name: "ProviderBusinessError", providerCode: "fungu.claude.loginRequired" },
    });
  });

  it("mengulang request saat TLS dicegat sesaat, lalu menjawab seperti biasa", async () => {
    const intercepted = asSdkMessages([
      successMessages()[0],
      {
        type: "result",
        subtype: "success",
        is_error: true,
        result:
          "API Error: Unable to connect to API: Self-signed certificate detected (SELF_SIGNED_CERT_IN_CHAIN).",
      },
    ]);
    let runs = 0;
    const flaky: ClaudeAgentQuery = (input) =>
      fakeQuery(runs++ === 0 ? intercepted : successMessages())(input);
    const model = createClaudeAgentLanguageModel(MODEL_ID, dependencies(flaky));
    const events = await collect(adapterFor(model, 2), "hi");
    expect(runs).toBe(2);
    expect(events.flatMap((event) => (event.type === "text_delta" ? [event.text] : [])).join("")).toBe(
      "Hello",
    );
    expect(events.at(-1)).toMatchObject({ type: "finish", finishReason: "stop" });
  });

  it("membatalkan query SDK saat stream dibatalkan pemanggil", async () => {
    let aborted = false;
    const hanging: ClaudeAgentQuery = ({ options }) => ({
      async *[Symbol.asyncIterator]() {
        yield successMessages()[0]!;
        await new Promise<void>((resolve) => {
          options.abortController.signal.addEventListener("abort", () => {
            aborted = true;
            resolve();
          });
        });
      },
    });
    const model = createClaudeAgentLanguageModel(MODEL_ID, dependencies(hanging));
    const controller = new AbortController();
    const pending = collect(adapterFor(model), "hi", controller.signal).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));
    controller.abort();
    await pending;
    expect(aborted).toBe(true);
  });
});

describe("R2: env anak untuk login langganan", () => {
  it("membuang API key, penanda sesi Claude lain, dan CLAUDE_CODE_SIMPLE", () => {
    const env = buildClaudeAgentEnv({
      PATH: "/bin",
      ANTHROPIC_API_KEY: "sk-test",
      ANTHROPIC_AUTH_TOKEN: "token-test",
      CLAUDECODE: "1",
      CLAUDE_CODE_ENTRYPOINT: "cli",
      CLAUDE_CODE_SIMPLE: "1",
    });
    expect(env.PATH).toBe("/bin");
    for (const name of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDECODE"]) {
      expect(env).not.toHaveProperty(name);
    }
    expect(env).not.toHaveProperty("CLAUDE_CODE_SIMPLE");
    expect(env).not.toHaveProperty("CLAUDE_CODE_ENTRYPOINT");
    expect(env.CLAUDE_CODE_DISABLE_CLAUDE_MDS).toBe("1");
  });

  it("mengirim env bersih ke query SDK", async () => {
    const seen: ClaudeAgentQueryOptions[] = [];
    const model = createClaudeAgentLanguageModel(
      MODEL_ID,
      dependencies(fakeQuery(successMessages(), seen), {
        env: { PATH: "/bin", ANTHROPIC_API_KEY: "sk-test" },
      }),
    );
    await collect(adapterFor(model), "hi");
    expect(seen[0]?.env).not.toHaveProperty("ANTHROPIC_API_KEY");
  });
});

// Run nyata: jalankan dengan FUNGU_CLAUDE_AGENT_LIVE=1 (butuh `claude` di PATH yang sudah login).
describe.skipIf(process.env.FUNGU_CLAUDE_AGENT_LIVE !== "1")("R2 live: claude asli, login langganan, tanpa API key", () => {
  it("menjawab satu prompt dengan apiKeySource none", { timeout: 180_000 }, async () => {
    // Tipe tangan C0 lebih sempit dari `Options` resmi SDK; C2 menggantinya dengan tipe resmi.
    const sdk = (await loadClaudeAgentSdk()) as unknown as { query: ClaudeAgentQuery };
    const executable = execFileSync(process.platform === "win32" ? "where" : "which", ["claude"], {
      encoding: "utf8",
    })
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0)!
      .trim();
    // Pastikan proses probe sendiri memang tidak membawa API key; env anak dibersihkan lagi di model.
    const source: NodeJS.ProcessEnv = { ...process.env };
    delete source.ANTHROPIC_API_KEY;
    let init: { model: string; apiKeySource: string } | undefined;
    const model = createClaudeAgentLanguageModel(
      process.env.FUNGU_CLAUDE_AGENT_LIVE_MODEL ?? MODEL_ID,
      {
        query: sdk.query,
        executable,
        cwd: os.tmpdir(),
        env: source,
        onInit: (value) => {
          init = value;
        },
      },
    );
    const events = await collect(adapterFor(model), "Reply with exactly the word: pong");
    const text = events
      .flatMap((event) => (event.type === "text_delta" ? [event.text] : []))
      .join("");
    // Bentuk nyata dicatat ke stdout supaya masuk Log spec (tanpa isi percakapan sensitif).
    process.stdout.write(
      `[claude-agent-probe] init=${JSON.stringify(init)} types=${[...new Set(events.map((e) => e.type))].join(",")} text=${JSON.stringify(text)} finish=${JSON.stringify(events.at(-1))}\n`,
    );
    expect(init?.apiKeySource).toBe("none");
    expect(text.toLowerCase()).toContain("pong");
    expect(events.at(-1)).toMatchObject({ type: "finish" });
  });
});

// Run nyata putaran tool (C2): tool ZCode ditawarkan lewat server MCP in-process, panggilan Claude
// ditahan, hasil melanjutkan proses yang sama, dan daftar tool yang berubah me-restart proses (R4).
// Mengukur biaya start/restart. Laporan JSON ke FUNGU_CLAUDE_AGENT_LIVE_REPORT bila diisi.
describe.skipIf(process.env.FUNGU_CLAUDE_AGENT_LIVE !== "1")("C2 live: putaran tool dan restart (R3, R4)", () => {
  type Prompt = LanguageModelV3CallOptions["prompt"];
  const readTool = {
    type: "function",
    name: "read_note",
    description: "Read the note file and return its single secret word.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
      additionalProperties: false,
    },
  } as never;
  const otherTool = { ...(readTool as object), name: "list_notes", description: "List note files." } as never;
  const ask: Prompt = [
    {
      role: "user",
      content: [
        {
          type: "text",
          text: "Call the read_note tool with path notes.txt, then reply with only the word it returns.",
        },
      ],
    },
  ];

  async function drain(stream: ReadableStream<LanguageModelV3StreamPart>) {
    const parts: LanguageModelV3StreamPart[] = [];
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return parts;
      parts.push(value);
    }
  }
  const followUp = (toolCallId: string, input: unknown): Prompt => [
    ...ask,
    { role: "assistant", content: [{ type: "tool-call", toolCallId, toolName: "read_note", input }] },
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId,
          toolName: "read_note",
          output: { type: "text", value: "PINEAPPLE" },
        },
      ],
    },
  ] as Prompt;

  it("menahan panggilan tool, melanjutkan proses yang sama, dan me-restart saat tool berubah", { timeout: 300_000 }, async () => {
    const sessions = new ClaudeAgentSessionRegistry();
    const model = new ClaudeAgentLanguageModel(process.env.FUNGU_CLAUDE_AGENT_LIVE_MODEL ?? MODEL_ID, {
      sessions,
      cwd: os.tmpdir(),
    });
    const report: Record<string, unknown> = {};

    // Putaran 1: tool-call, lalu lanjut dengan hasil (proses yang sama).
    const t0 = Date.now();
    const step1 = await drain((await model.doStream({ prompt: ask, tools: [readTool] })).stream);
    report.firstStepMs = Date.now() - t0;
    report.startupMs = sessions.stats.lastStartupMs;
    const call = step1.find((part) => part.type === "tool-call");
    expect(call).toMatchObject({ toolName: "read_note" });
    const callId = (call as { toolCallId: string }).toolCallId;
    expect(sessions.size).toBe(1);
    const t1 = Date.now();
    const step2 = await drain(
      (await model.doStream({ prompt: followUp(callId, JSON.parse((call as { input: string }).input)), tools: [readTool] })).stream,
    );
    report.continuationMs = Date.now() - t1;
    const text2 = step2.flatMap((part) => (part.type === "text-delta" ? [part.delta] : [])).join("");
    expect(text2.toLowerCase()).toContain("pineapple");
    expect(sessions.stats).toMatchObject({ starts: 1, continuations: 1, restarts: 0 });

    // Putaran 2: tool berubah di tengah putaran -> restart dari transkrip (R4).
    const step1b = await drain((await model.doStream({ prompt: ask, tools: [readTool] })).stream);
    const callB = step1b.find((part) => part.type === "tool-call") as { toolCallId: string; input: string };
    const t2 = Date.now();
    const step2b = await drain(
      (await model.doStream({ prompt: followUp(callB.toolCallId, JSON.parse(callB.input)), tools: [readTool, otherTool] })).stream,
    );
    report.restartStepMs = Date.now() - t2;
    report.restartStartupMs = sessions.stats.lastRestartStartupMs;
    report.restartInputTokens = (step2b.find((part) => part.type === "finish") as { usage: { inputTokens: { total?: number; cacheRead?: number } } }).usage.inputTokens;
    expect(sessions.stats.restarts).toBe(1);
    const text2b = step2b.flatMap((part) => (part.type === "text-delta" ? [part.delta] : [])).join("");
    expect(text2b.length).toBeGreaterThan(0);
    report.stats = sessions.stats;
    if (process.env.FUNGU_CLAUDE_AGENT_LIVE_REPORT) {
      writeFileSync(process.env.FUNGU_CLAUDE_AGENT_LIVE_REPORT, JSON.stringify(report, null, 2));
    }
    sessions.stopAll();
  });
});
