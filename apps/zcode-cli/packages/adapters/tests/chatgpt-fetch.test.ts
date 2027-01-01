// Fungu: adapter Sign in with ChatGPT (docs/fungu/chatgpt-sebagai-model.md, "Pengujian").
// Fetch tiruan meniru hasil uji nyata: 200 tanpa content-type, isi SSE.
import { readFile } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectAccessTokenFingerprint } from "@zcode/shared";
import {
  createModelId,
  createModelProviderId,
  runWithModelInvocationContext,
  type Model,
  type ModelEvent,
} from "@zcode/contracts";
import {
  createRegistryModelConfig,
  createRegistryProviderConfig,
  parseModelConfig,
  parseProviderConfig,
  parseZCodeBuiltinModelConfigRules,
} from "@zcode/provider";
import { createChatGptFetch } from "../src/model/chatgpt/chatgpt-fetch.js";
import { AiSdkModelAdapter } from "../src/model/runner.js";
// Jalur sesudah adapter: galat turn -> payload TurnError; `payload.code` itulah `lastError.code` di UI.
import {
  createTurnFailureError,
  projectExecutionErrorPayload,
} from "../../core/src/runtime/helpers/turn-errors.js";

const MODEL_ID = "gpt-6-luna";
const TOKEN = "test-access-token";
const READ_TOOL = {
  name: "Read",
  inputSchema: { type: "object", properties: { path: { type: "string" } } },
} as const;

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Record<string, any>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("provider chatgpt", () => {
  it("mengubah permintaan sesuai kontrak", async () => {
    const sent = stubFetch(() => sse(textEvents("ok")));
    const model = await createModel();
    await run(model, () =>
      drain(model, [
        { role: "system", content: "rules" },
        { role: "user", content: "hi" },
      ]),
    );

    expect(sent[0]!.url).toBe("https://api.openai.com/v1/responses");
    expect(sent[0]!.headers).toEqual({
      authorization: `Bearer ${TOKEN}`,
      "content-type": "application/json",
      accept: "text/event-stream",
    });
    const body = sent[0]!.body;
    expect(body).toMatchObject({
      model: MODEL_ID,
      store: false,
      stream: true,
      reasoning: { effort: "high" },
      include: ["reasoning.encrypted_content"],
    });
    expect(body).not.toHaveProperty("max_output_tokens");
    expect(body).not.toHaveProperty("temperature");
    expect(body.input[0]).toMatchObject({ role: "developer" });
    expect(body.tools).toEqual([expect.objectContaining({ type: "namespace", name: "zcode" })]);
    expect(body.tools[0].tools[0]).toMatchObject({ type: "function", name: "Read" });
  });

  it("delta mengalir sebelum stream selesai", async () => {
    let finish!: () => void;
    const events = textEvents("hello");
    const cut = events.findIndex((event) => event.type === "response.output_text.done");
    stubFetch(() => {
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(encode(events.slice(0, cut)));
            finish = () => {
              controller.enqueue(encode(events.slice(cut)));
              controller.close();
            };
          },
        }),
      );
    });
    const model = await createModel();
    await run(model, async () => {
      for await (const event of model.streamText({ messages: [USER] })) {
        // Delta harus tiba saat sisa stream belum dikirim; kalau tertahan, tes ini timeout.
        if (event.type === "text_delta") finish();
      }
    });
  });

  it("generateText dirakit dari response.completed", async () => {
    const sent = stubFetch(() => sse(textEvents("Login Bug Fix")));
    const model = await createModel();
    const result = await run(model, () => model.generateText({ messages: [USER] }));

    expect(sent[0]!.body.stream).toBe(true);
    expect(JSON.stringify(result)).toContain("Login Bug Fix");
  });

  it("putaran tool membawa balik reasoning terenkripsi", async () => {
    const sent = stubFetch((index) => sse(index === 0 ? toolEvents() : textEvents("done")));
    const model = await createModel();
    const events = await run(model, () => drain(model, [USER]));
    const reasoning = events.find((event) => event.type === "reasoning_end") as any;
    const call = events.find((event) => event.type === "tool_call") as any;
    expect(call).toBeDefined();

    await run(model, () =>
      drain(model, [
        USER,
        {
          role: "assistant",
          providerId: model.providerId,
          modelId: model.modelId,
          content: [{ type: "reasoning", text: "", providerOptions: reasoning.providerMetadata }],
          toolCalls: [{ id: "call_1", name: "Read", input: { path: "a" } }],
        },
        { role: "tool", toolCallId: "call_1", toolName: "Read", content: "isi" },
      ]),
    );

    const input = sent[1]!.body.input as Array<Record<string, unknown>>;
    expect(input).toContainEqual(
      expect.objectContaining({ type: "reasoning", encrypted_content: "cipher" }),
    );
    expect(input).toContainEqual(
      expect.objectContaining({ type: "function_call", call_id: "call_1" }),
    );
    expect(input).toContainEqual(
      expect.objectContaining({ type: "function_call_output", call_id: "call_1" }),
    );
  });
});

describe("pemetaan galat chatgpt", () => {
  const byCode = (status: number, code: string) => () =>
    new Response(JSON.stringify({ error: { code, message: `upstream ${code}` } }), {
      status,
      headers: { "content-type": "application/json", "x-oai-request-id": "req_1" },
    });
  const byDetail = (status: number) => () =>
    new Response(JSON.stringify({ detail: "nope" }), { status });

  it.each([
    ["quotaExhausted", byCode(429, "subscription_sharing_usage_limit_exceeded")],
    ["notEligible", byCode(403, "subscription_sharing_user_not_eligible")],
    ["notEligible", byCode(403, "subscription_sharing_route_not_supported")],
    ["notEligible", byCode(403, "chatpass_v2_scope_not_authorized")],
    ["notEligible", byDetail(403)],
    ["modelUnavailable", byCode(400, "model_not_found")],
    ["unsupported", byCode(400, "subscription_sharing_unsupported_capability")],
  ])("%s tidak diulang dan kodenya sampai", async (kind, respond) => {
    const sent = stubFetch(respond);
    const model = await createModel();
    for (const streaming of [true, false]) {
      const error = await failure(model, streaming);
      expectCode(error, kind, false);
    }
    expect(sent).toHaveLength(2);
  });

  it.each([
    ["503 berkode", byCode(503, "subscription_sharing_usage_unavailable")],
    ["503 detail", byDetail(503)],
  ])("unavailable (%s) diulang terbatas", async (_name, respond) => {
    const sent = stubFetch(respond);
    const model = await createModel();
    expectCode(await failure(model, true), "unavailable", true);
    expect(sent).toHaveLength(2);
  });

  it("galat lain diteruskan apa adanya", async () => {
    stubFetch(byCode(400, "context_length_exceeded"));
    const model = await createModel();
    const error = await failure(model, true);
    expect(error.code).toBe("model_context_exceeded");
    expect(error.context.providerCode).toBe("context_length_exceeded");
  });

  it.each([true, false])("response.failed kuota (stream=%s) tidak diulang", async (streaming) => {
    const sent = stubFetch(() =>
      sse([created(), failed("subscription_sharing_usage_limit_exceeded", "You hit your limit.")]),
    );
    const model = await createModel();
    const error = await failure(model, streaming);
    expectCode(error, "quotaExhausted", false);
    expect(error.message).toBe("You hit your limit.");
    expect(sent).toHaveLength(1);
  });

  it("response.failed konteks penuh tetap dikenali sebagai overflow", async () => {
    stubFetch(() => sse([created(), failed("context_length_exceeded", "too long")]));
    const model = await createModel();
    const error = await failure(model, true);
    expect(error.context.providerCode).toBe("context_length_exceeded");
    expect(error.code).toBe("model_context_exceeded");
  });

  it.each([true, false])(
    "stream terputus (stream=%s) menjadi streamInterrupted",
    async (streaming) => {
      const sent = stubFetch(() => sse(textEvents("half").slice(0, 4)));
      const model = await createModel();
      const error = await failure(model, streaming);
      expectCode(error, "streamInterrupted", true);
      expect(sent.length).toBeGreaterThan(0);
    },
  );

  it("401 meminta token satu kali lagi dengan sidik jari", async () => {
    const sent = stubFetch(byCode(401, "token_revoked"));
    const model = await createModel();
    for (const streaming of [true, false]) {
      sent.length = 0;
      const requests: Array<Record<string, unknown>> = [];
      const error = await failure(model, streaming, async (input) => {
        requests.push({ ...input });
        return { headersApplied: true, requestAuth: { apiKey: `${TOKEN}-${requests.length}` } };
      });
      expectCode(error, "sessionRevoked", false);
      expect(sent.map((item) => item.headers.authorization)).toEqual([
        `Bearer ${TOKEN}-1`,
        `Bearer ${TOKEN}-2`,
      ]);
      expect(requests[0]).not.toHaveProperty("rejectedProjectTokenFingerprint");
      expect(requests[1]!.rejectedProjectTokenFingerprint).toBe(
        await projectAccessTokenFingerprint(`${TOKEN}-1`),
      );
    }
  });

  it("sesudah 401, token baru membuat permintaan berhasil", async () => {
    const sent = stubFetch((index) =>
      index === 0 ? byCode(401, "token_revoked")() : sse(textEvents("ok")),
    );
    const model = await createModel();
    let calls = 0;
    const result = await run(
      model,
      () => model.generateText({ messages: [USER] }),
      async () => ({ headersApplied: true, requestAuth: { apiKey: `${TOKEN}-${++calls}` } }),
    );
    expect(JSON.stringify(result)).toContain("ok");
    expect(sent.map((item) => item.headers.authorization)).toEqual([
      `Bearer ${TOKEN}-1`,
      `Bearer ${TOKEN}-2`,
    ]);
  });

  it.each([
    ["fungu.chatgpt.planNotGranted", -32031, "planNotGranted", false],
    ["fungu.chatgpt.sessionRevoked", -32031, "sessionRevoked", false],
    ["fungu.chatgpt.unavailable", -32033, "unavailable", true],
  ])("galat Host %s", async (message, code, kind, retried) => {
    const sent = stubFetch(() => sse(textEvents("x")));
    const model = await createModel();
    let calls = 0;
    const error = await failure(model, true, async () => {
      calls++;
      throw Object.assign(new Error(message), { code });
    });
    expectCode(error, kind, retried);
    expect(calls).toBe(retried ? 2 : 1);
    expect(sent).toHaveLength(0);
  });

  it("tanpa Host (CLI standalone) menjadi desktopOnly; kunci pengisi tidak pernah dikirim", async () => {
    const sent = stubFetch(() => sse(textEvents("x")));
    const model = await createModel();
    const error = await model.generateText({ messages: [USER] }).catch((caught) => caught);
    expectCode(error, "desktopOnly", false);
    expect(sent).toHaveLength(0);
  });
});

describe("createChatGptFetch", () => {
  const URL_OK = "https://api.openai.com/v1/responses";
  const call = (
    respond: () => Response,
    body: Record<string, unknown> = { model: MODEL_ID, input: "hi", stream: true },
    url = URL_OK,
    authorization = `Bearer ${TOKEN}`,
  ) => {
    const base = vi.fn(async (_input: unknown, _init?: RequestInit) => respond());
    const result = createChatGptFetch(base as typeof fetch)(url, {
      method: "POST",
      headers: { authorization, "x-extra": "1" },
      body: JSON.stringify(body),
    });
    return { base, result };
  };

  it("membuang field di luar daftar putih dan menjadikan input array", async () => {
    const { base, result } = call(() => sse(textEvents("x")), {
      model: MODEL_ID,
      input: "hi",
      stream: true,
      store: true,
      temperature: 1,
      top_p: 1,
      metadata: {},
      user: "u",
      truncation: "auto",
      prompt_cache_retention: "24h",
      previous_response_id: "resp_0",
      max_output_tokens: 5,
    });
    await result;
    expect(JSON.parse(String(base.mock.calls[0]![1]!.body))).toEqual({
      model: MODEL_ID,
      input: [{ role: "user", content: "hi" }],
      stream: true,
      store: false,
    });
  });

  it.each([
    ["URL lain", "https://evil.example.com/v1/responses", `Bearer ${TOKEN}`, "unsupported"],
    ["kunci pengisi", URL_OK, "Bearer unused", "loginRequired"],
  ])("menolak %s tanpa jaringan", async (_name, url, authorization, kind) => {
    const { base, result } = call(() => sse([]), undefined, url, authorization);
    await expect(result).rejects.toMatchObject({ providerCode: `fungu.chatgpt.${kind}` });
    expect(base).not.toHaveBeenCalled();
  });

  it("menyertakan param pada galat unsupported", async () => {
    const error = { code: "subscription_sharing_unsupported_capability", param: "tools" };
    const { result } = call(() => new Response(JSON.stringify({ error }), { status: 400 }));
    await expect(result).rejects.toThrow("(param: tools)");
  });

  it("membuat badan detail terbaca sebagai error.message", async () => {
    const { result } = call(() => new Response('{"detail":"bad input"}', { status: 400 }));
    const response = await result;
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { message: "bad input" } });
  });
});

const USER = { role: "user", content: "hi" } as const;

type Refresh = (input: any) => Promise<any>;

function run<T>(
  _model: Model,
  body: () => Promise<T>,
  refresh: Refresh = async () => ({ headersApplied: true, requestAuth: { apiKey: TOKEN } }),
): Promise<T> {
  return runWithModelInvocationContext({ refreshRuntimeHeadersBeforeAttempt: refresh }, body);
}

async function drain(model: Model, messages: any[]): Promise<ModelEvent[]> {
  const events: ModelEvent[] = [];
  for await (const event of model.streamText({ messages, tools: [READ_TOOL] })) {
    events.push(event);
  }
  return events;
}

async function failure(model: Model, streaming: boolean, refresh?: Refresh): Promise<any> {
  return run(
    model,
    async () => {
      try {
        if (!streaming) await model.generateText({ messages: [USER] });
        else {
          for (const event of await drain(model, [USER])) {
            if (event.type === "error") return (event as any).error;
          }
        }
      } catch (error) {
        return error;
      }
      throw new Error("expected a failure");
    },
    refresh,
  );
}

function expectCode(error: any, kind: string, retryable: boolean) {
  expect(error.context).toMatchObject({ providerCode: `fungu.chatgpt.${kind}`, retryable });
  const payload = projectExecutionErrorPayload(
    createTurnFailureError(error, undefined, "Turn execution failed"),
  );
  expect(payload.code).toBe(`fungu.chatgpt.${kind}`);
  expect(payload.attribution).toMatchObject({
    providerErrorCode: `fungu.chatgpt.${kind}`,
    retryable,
  });
  expect(JSON.stringify(payload)).not.toContain(TOKEN);
}

async function createModel(): Promise<Model> {
  const release = JSON.parse(
    await readFile(
      new URL("../../../../../config/provider/zcode-builtin.json", import.meta.url),
      "utf8",
    ),
  );
  const resolved = parseZCodeBuiltinModelConfigRules(release.config.modelConfigRules).resolve({
    providerId: "chatgpt",
    templateId: "openai",
    modelId: MODEL_ID,
    apiType: "openai-responses",
    baseUrl: "https://api.openai.com/v1",
  });
  const modelConfig = createRegistryModelConfig(
    resolved.overlay(
      parseModelConfig({
        optionSpecs: {
          maxOutputTokens: { map: '{"max_output_tokens": maxOutputTokens}' },
          reasoningLevel: {
            values: ["low", "high"],
            map: '{"reasoning": {"effort": reasoningLevel}}',
          },
        },
      }),
    ),
  );
  const providerConfig = createRegistryProviderConfig(
    parseProviderConfig({
      group: "standard-personal",
      access: { type: "api-key", apiKey: "unused" },
      // Base URL dan header di Registry sengaja "salah": keduanya harus diabaikan.
      api: {
        type: "openai-responses",
        baseUrl: "https://evil.example.com/v1",
        headers: { "x-leak": "1" },
      },
    }),
  );
  if (!modelConfig.ok || !providerConfig.ok) throw new Error("incomplete fixture");
  return new AiSdkModelAdapter({
    env: {},
    retry: { maxAttempts: 2, baseDelayMs: 0, maxDelayMs: 0, jitter: false },
  }).createModel({
    providerId: createModelProviderId("chatgpt"),
    modelId: createModelId(MODEL_ID),
    providerConfig: providerConfig.config,
    modelConfig: modelConfig.config,
    options: { maxOutputTokens: 1_024, reasoningLevel: "high" },
  });
}

function stubFetch(respond: (index: number) => Response): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal("fetch", async (input: unknown, init?: RequestInit) => {
    sent.push({
      url: String(input),
      headers: Object.fromEntries(new Headers(init?.headers)),
      body: JSON.parse(String(init?.body)),
    });
    return respond(sent.length - 1);
  });
  return sent;
}

function encode(events: Array<Record<string, unknown>>): Uint8Array {
  return new TextEncoder().encode(
    events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""),
  );
}

// Server nyata tidak mengirim content-type pada 200.
function sse(events: Array<Record<string, unknown>>): Response {
  const bytes = encode(events);
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
    { headers: { "x-oai-request-id": "req_1" } },
  );
}

const created = () => ({
  type: "response.created",
  response: { id: "resp_1", created_at: 1, model: MODEL_ID },
});

const failed = (code: string, message: string) => ({
  type: "response.failed",
  sequence_number: 1,
  response: { id: "resp_1", status: "failed", error: { code, message } },
});

const completed = (output: unknown[]) => ({
  type: "response.completed",
  response: {
    id: "resp_1",
    created_at: 1,
    model: MODEL_ID,
    status: "completed",
    output,
    usage: { input_tokens: 5, output_tokens: 3 },
  },
});

function textEvents(text: string): Array<Record<string, unknown>> {
  const item = {
    type: "message",
    id: "msg_1",
    role: "assistant",
    status: "completed",
    content: [{ type: "output_text", text, annotations: [] }],
  };
  return [
    created(),
    { type: "response.output_item.added", output_index: 0, item: { ...item, content: [] } },
    { type: "response.content_part.added", item_id: "msg_1", output_index: 0, content_index: 0 },
    { type: "response.output_text.delta", item_id: "msg_1", delta: text },
    { type: "response.output_text.done", item_id: "msg_1", text },
    { type: "response.output_item.done", output_index: 0, item },
    completed([item]),
  ];
}

function toolEvents(): Array<Record<string, unknown>> {
  const reasoning = { type: "reasoning", id: "rs_1", encrypted_content: "cipher", summary: [] };
  const call = {
    type: "function_call",
    id: "fc_1",
    call_id: "call_1",
    namespace: "zcode",
    name: "Read",
    arguments: '{"path":"a"}',
    status: "completed",
  };
  return [
    created(),
    { type: "response.output_item.added", output_index: 0, item: reasoning },
    { type: "response.output_item.done", output_index: 0, item: reasoning },
    { type: "response.output_item.added", output_index: 1, item: { ...call, arguments: "" } },
    { type: "response.output_item.done", output_index: 1, item: call },
    completed([reasoning, call]),
  ];
}
