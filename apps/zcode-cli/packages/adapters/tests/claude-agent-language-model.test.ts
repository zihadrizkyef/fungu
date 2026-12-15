// Probe C0 (docs/fungu/claude-sebagai-model.md): R1 dan R2.
// R1 (selalu jalan): LanguageModelV3 buatan kita lolos lewat `ai` v6 dan runner stream ZCode
//   (`AiSdkModelAdapter` -> `runStreamText` -> `ModelStreamEvent`) dengan `query` tiruan.
// R2 (hanya bila FUNGU_CLAUDE_AGENT_PROBE_SDK diisi): run nyata ke `claude` yang sudah login,
//   tanpa ANTHROPIC_API_KEY. Memakai kuota langganan, jadi tidak jalan otomatis.
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { streamText as aiStreamText } from "ai";
import type { ModelStreamEvent } from "@zcode/contracts";
import type { AiSdkModelRuntime } from "../src/model/runner.js";
import {
  buildClaudeAgentEnv,
  createClaudeAgentLanguageModel,
  type ClaudeAgentMessage,
  type ClaudeAgentModelDependencies,
  type ClaudeAgentQuery,
  type ClaudeAgentQueryOptions,
} from "../src/model/claude-agent/index.js";
import { executeAdapterStreamText } from "./test-adapter-model.js";
import { TestAiSdkModelAdapter, TestProviderConfigFixture } from "./test-provider-config.js";

const PROVIDER_ID = "claude-agent-probe";
const MODEL_ID = "haiku";

/** Runtime ZCode asli (`ai.streamText`), hanya `model`-nya diganti model Claude Agent. */
function adapterFor(model: ReturnType<typeof createClaudeAgentLanguageModel>) {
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
    retry: { maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0, jitter: false },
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
  return [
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
  ];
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
    const failure: ClaudeAgentMessage[] = [
      {
        type: "result",
        subtype: "error_during_execution",
        is_error: true,
        errors: ["Not logged in"],
      },
    ];
    const model = createClaudeAgentLanguageModel(MODEL_ID, dependencies(fakeQuery(failure)));
    const error = await collect(adapterFor(model), "hi").then(
      () => undefined,
      (caught: unknown) => caught,
    );
    // Runner ZCode membungkus kegagalan; pesan asli Claude tetap ada di `cause` (bahan klasifikasi C2).
    expect(error).toMatchObject({
      code: "model_request_failed",
      cause: { name: "ClaudeAgentRequestError", message: "Not logged in" },
    });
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

// Run nyata: node tests dijalankan dengan FUNGU_CLAUDE_AGENT_PROBE_SDK=<folder node_modules SDK>.
// Sengaja di luar repo: dependensi SDK belum diputuskan (C1).
const probeSdkRoot = process.env.FUNGU_CLAUDE_AGENT_PROBE_SDK;
describe.skipIf(!probeSdkRoot)("R2 live: claude asli, login langganan, tanpa API key", () => {
  it("menjawab satu prompt dengan apiKeySource none", { timeout: 180_000 }, async () => {
    const sdkEntry = pathToFileURL(
      path.join(probeSdkRoot!, "node_modules", "@anthropic-ai", "claude-agent-sdk", "sdk.mjs"),
    ).href;
    const sdk = (await import(/* @vite-ignore */ sdkEntry)) as { query: ClaudeAgentQuery };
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
      process.env.FUNGU_CLAUDE_AGENT_PROBE_MODEL ?? MODEL_ID,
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
