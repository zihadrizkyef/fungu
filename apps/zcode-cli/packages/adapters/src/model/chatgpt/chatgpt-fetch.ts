// Fungu: pembungkus fetch Sign in with ChatGPT (docs/fungu/chatgpt-sebagai-model.md, "Inferensi").
// Dipasang di lapisan paling dalam sebelum jaringan (sesudah option map), sehingga body yang
// disaring di sini adalah body yang benar-benar dikirim.
import { CHATGPT_API_BASE_URL } from "@zcode/shared/chatgpt";
import { ChatGptRequestError, mapChatGptFailure } from "./chatgpt-error.js";

type ProviderFetch = typeof globalThis.fetch;
type Json = Record<string, unknown>;

const RESPONSES_URL = `${CHATGPT_API_BASE_URL}/responses`;
const TOOL_NAMESPACE = "zcode";
const BODY_FIELDS = [
  "model",
  "input",
  "instructions",
  "tools",
  "tool_choice",
  "parallel_tool_calls",
  "reasoning",
  "include",
  "text",
  "store",
  "stream",
];

export function createChatGptFetch(baseFetch: ProviderFetch): ProviderFetch {
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    // 安全边界：access token 只能发往固定端点。
    if (url !== RESPONSES_URL) {
      throw new ChatGptRequestError({
        kind: "unsupported",
        message: "ChatGPT sign-in only supports the Responses endpoint.",
      });
    }
    const authorization = new Headers(init?.headers).get("authorization");
    if (!authorization || authorization === "Bearer unused") {
      throw new ChatGptRequestError({ kind: "loginRequired" });
    }
    const source = JSON.parse(String(init?.body)) as Json;
    const streaming = source.stream === true;

    let response: Response;
    try {
      response = await baseFetch(RESPONSES_URL, {
        ...init,
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify(toChatGptBody(source)),
      });
    } catch (error) {
      throw toChatGptError(error) ?? error;
    }

    if (!response.ok) return mapErrorResponse(response);
    if (!response.body) throw new ChatGptRequestError({ kind: "streamInterrupted" });
    const requestId = response.headers.get("x-oai-request-id") ?? undefined;
    if (!streaming) return assembleResponse(response, requestId);

    // 成功响应不带 content-type；不补上的话，外层 compat 会读完整个流，流式输出失效。
    const headers = new Headers(response.headers);
    headers.set("content-type", "text/event-stream");
    headers.delete("content-length");
    headers.delete("content-encoding");
    return new Response(guardEventStream(response.body, requestId), {
      headers,
      status: response.status,
    });
  };
}

function toChatGptBody(source: Json): Json {
  const body: Json = {};
  for (const field of BODY_FIELDS) {
    if (source[field] !== undefined) body[field] = source[field];
  }
  body.store = false;
  body.stream = true;
  const items =
    typeof body.input === "string" ? [{ role: "user", content: body.input }] : body.input;
  body.input = (Array.isArray(items) ? items : []).map((item: Json) =>
    item.role === "system" ? { ...item, role: "developer" } : item,
  );
  if (Array.isArray(body.tools)) {
    const tools = body.tools as Json[];
    const functions = tools.filter((tool) => tool.type === "function");
    body.tools = [
      ...tools.filter((tool) => tool.type !== "function"),
      ...(functions.length
        ? [
            {
              type: "namespace",
              name: TOOL_NAMESPACE,
              description: "ZCode tools",
              tools: functions,
            },
          ]
        : []),
    ];
  }
  return body;
}

/** 下层的业务错误 fetch 对带 code 的非 2xx 直接抛 ProviderBusinessError，这里按上游码改写。 */
function toChatGptError(error: unknown): ChatGptRequestError | undefined {
  const record = asRecord(error);
  if (record.isProviderBusinessError !== true) return undefined;
  const headers = asRecord(record.responseHeaders);
  const upstream = asRecord(asRecord(record.responseBodySummary).error);
  return mapChatGptFailure({
    httpStatus: asNumber(record.responseStatus),
    code: record.providerCode === undefined ? undefined : String(record.providerCode),
    message: asString(record.providerMessage),
    param: asString(upstream.param),
    requestId: asString(headers["x-oai-request-id"]) ?? asString(record.providerRequestId),
  });
}

async function mapErrorResponse(response: Response): Promise<Response> {
  const text = await response.text();
  const body = parseJson(text);
  const upstream = asRecord(body.error);
  const detail = asString(body.detail);
  const mapped = mapChatGptFailure({
    httpStatus: response.status,
    code: asString(upstream.code),
    message: asString(upstream.message) ?? detail,
    param: asString(upstream.param),
    requestId: response.headers.get("x-oai-request-id") ?? undefined,
    detailOnly: detail !== undefined && asString(upstream.code) === undefined,
  });
  if (mapped) throw mapped;

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.set("content-type", "application/json");
  return new Response(
    detail !== undefined && body.error === undefined
      ? JSON.stringify({ error: { message: detail } })
      : text,
    { headers, status: response.status, statusText: response.statusText },
  );
}

interface SseEvent {
  raw: string;
  data: Json;
}

/** 按完整事件切分 SSE；`rest` 是尚未收完的尾部。 */
function splitEvents(buffer: string): { events: SseEvent[]; rest: string } {
  const parts = buffer.split(/\r?\n\r?\n/);
  const rest = parts.pop() ?? "";
  return { events: parts.filter((part) => part.trim()).map(toSseEvent), rest };
}

function toSseEvent(raw: string): SseEvent {
  const data = raw
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  return { raw, data: parseJson(data) };
}

function readStreamFailure(data: Json, requestId: string | undefined) {
  const upstream =
    data.type === "response.failed"
      ? asRecord(asRecord(data.response).error)
      : asRecord(data.error);
  const source = Object.keys(upstream).length ? upstream : data;
  const code = asString(source.code);
  const message = asString(source.message) ?? "ChatGPT response failed.";
  const param = asString(source.param);
  return {
    mapped: mapChatGptFailure({ code, message, param, requestId }),
    error: {
      type: asString(upstream.type) ?? "error",
      code: code ?? null,
      message,
      param: param ?? null,
    },
  };
}

/**
 * 原样转发事件并守住两件事：response.failed 保留错误码；没有终止事件就断流视为错误。
 */
function guardEventStream(
  body: ReadableStream<Uint8Array>,
  requestId: string | undefined,
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let terminal = false;
  // controller.error() 会丢掉队列里未读的数据，所以错误留到下一次 pull 再抛。
  let failure: ChatGptRequestError | undefined;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        if (failure) {
          void reader.cancel().catch(() => undefined);
          controller.error(failure);
          return;
        }
        const { done, value } = await reader.read();
        buffer += done ? `${decoder.decode()}\n\n` : decoder.decode(value, { stream: true });
        const split = splitEvents(buffer);
        buffer = split.rest;
        let output = "";
        for (const event of split.events) {
          const type = event.data.type;
          if (type === "response.failed" || type === "error") {
            const result = readStreamFailure(event.data, requestId);
            terminal = true;
            if (result.mapped) {
              failure = result.mapped;
              break;
            }
            // 未映射的错误改写成 SDK 认识、且带 code 的 error 事件（超长上下文等）。
            output += `event: error\ndata: ${JSON.stringify({
              type: "error",
              sequence_number: asNumber(event.data.sequence_number) ?? 0,
              error: result.error,
            })}\n\n`;
            continue;
          }
          if (type === "response.completed" || type === "response.incomplete") terminal = true;
          output += `${event.raw}\n\n`;
        }
        if (done && !terminal) {
          failure = new ChatGptRequestError({ kind: "streamInterrupted", requestId });
        }
        if (output) {
          controller.enqueue(encoder.encode(output));
          if (done && !failure) controller.close();
          return;
        }
        if (done && !failure) {
          controller.close();
          return;
        }
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

/** generateText（标题、压缩）不带 stream，而上游强制流式：读完后拼回 JSON。 */
async function assembleResponse(
  response: Response,
  requestId: string | undefined,
): Promise<Response> {
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.set("content-type", "application/json");
  const { events } = splitEvents(`${await response.text()}\n\n`);
  for (const { data } of events) {
    if (data.type === "response.completed" || data.type === "response.incomplete") {
      return new Response(JSON.stringify(data.response), { headers, status: 200 });
    }
    if (data.type === "response.failed" || data.type === "error") {
      const result = readStreamFailure(data, requestId);
      if (result.mapped) throw result.mapped;
      return new Response(JSON.stringify({ error: result.error }), { headers, status: 400 });
    }
  }
  throw new ChatGptRequestError({ kind: "streamInterrupted", requestId });
}

function parseJson(text: string): Json {
  try {
    return asRecord(JSON.parse(text));
  } catch {
    return {};
  }
}

function asRecord(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}
