// Pembantu tes Claude Agent: `query()` dan `createSdkMcpServer()` tiruan (tanpa login, tanpa proses `claude`).
// Tiruan ini meniru urutan pesan `claude` 2.1.335 yang diamati pada run nyata (C2): untuk tool,
// `assistant` (blok tool_use lengkap) datang sebelum `content_block_stop` dan `message_stop`,
// lalu handler MCP dipanggil dengan `_meta["claudecode/toolUseId"]` dan menunggu hasil.
import os from "node:os";
import { vi } from "vitest";
import { ClaudeAgentCheckpoints } from "../src/model/claude-agent/index.js";
import type {
  ClaudeAgentMessage,
  ClaudeAgentModelDependencies,
  ClaudeAgentQuery,
  ClaudeAgentQueryOptions,
  ClaudeAgentUserContent,
} from "../src/model/claude-agent/index.js";
import type {
  ClaudeAgentCreateSdkMcpServer,
  ClaudeAgentMcpToolDefinition,
} from "../src/model/claude-agent/index.js";

export const asSdk = (message: unknown): ClaudeAgentMessage => message as ClaudeAgentMessage;

const base = { parent_tool_use_id: null, session_id: "s1" };
let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

export const USAGE = { input_tokens: 12, cache_read_input_tokens: 3, cache_creation_input_tokens: 0 };

export function initMessage(
  tools: readonly string[] = [],
  mcpStatus: "connected" | "failed" = "connected",
): ClaudeAgentMessage {
  return asSdk({
    type: "system",
    subtype: "init",
    session_id: "s1",
    uuid: uuid(),
    model: "claude-haiku",
    apiKeySource: "none",
    tools,
    mcp_servers: tools.length > 0 ? [{ name: "fungu", status: mcpStatus, source: "sdk" }] : [],
  });
}

function streamEvent(event: unknown): ClaudeAgentMessage {
  return asSdk({ type: "stream_event", ...base, uuid: uuid(), event });
}

/** Satu jawaban teks lengkap (satu pesan API). */
export function textReply(id: string, text: string, usage = USAGE): ClaudeAgentMessage[] {
  return [
    streamEvent({ type: "message_start", message: { id, model: "claude-haiku", usage } }),
    streamEvent({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
    streamEvent({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }),
    asSdk({
      type: "assistant",
      ...base,
      uuid: uuid(),
      message: { id, content: [{ type: "text", text }], usage: { ...usage, output_tokens: 7 } },
    }),
    streamEvent({ type: "content_block_stop", index: 0 }),
    streamEvent({ type: "message_delta", usage: { ...usage, output_tokens: 7 } }),
    streamEvent({ type: "message_stop" }),
  ];
}

/** Satu jawaban dengan blok thinking lalu teks (satu pesan API), seperti model dengan effort aktif. */
export function thinkingReply(
  id: string,
  thinking: string,
  text: string,
  usage = USAGE,
): ClaudeAgentMessage[] {
  return [
    streamEvent({ type: "message_start", message: { id, model: "claude-haiku", usage } }),
    streamEvent({
      type: "content_block_start",
      index: 0,
      content_block: { type: "thinking", thinking: "" },
    }),
    streamEvent({
      type: "content_block_delta",
      index: 0,
      delta: { type: "thinking_delta", thinking },
    }),
    streamEvent({ type: "content_block_stop", index: 0 }),
    streamEvent({ type: "content_block_start", index: 1, content_block: { type: "text", text: "" } }),
    streamEvent({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text } }),
    asSdk({
      type: "assistant",
      ...base,
      uuid: uuid(),
      message: {
        id,
        content: [
          { type: "thinking", thinking },
          { type: "text", text },
        ],
        usage: { ...usage, output_tokens: 7 },
      },
    }),
    streamEvent({ type: "content_block_stop", index: 1 }),
    streamEvent({ type: "message_delta", usage: { ...usage, output_tokens: 7 } }),
    streamEvent({ type: "message_stop" }),
  ];
}

/** Pesan API yang memanggil tool (satu atau beberapa), tanpa teks. */
export function toolUseReply(
  id: string,
  calls: ReadonlyArray<{ toolUseId: string; mcpName: string; input: Record<string, unknown> }>,
  usage = USAGE,
): ClaudeAgentMessage[] {
  const messages: ClaudeAgentMessage[] = [
    streamEvent({ type: "message_start", message: { id, model: "claude-haiku", usage } }),
  ];
  calls.forEach((call, index) => {
    messages.push(
      streamEvent({
        type: "content_block_start",
        index,
        content_block: { type: "tool_use", id: call.toolUseId, name: call.mcpName },
      }),
      asSdk({
        type: "assistant",
        ...base,
        uuid: uuid(),
        message: {
          id,
          content: [{ type: "tool_use", id: call.toolUseId, name: call.mcpName, input: call.input }],
          usage,
        },
      }),
      streamEvent({ type: "content_block_stop", index }),
    );
  });
  messages.push(
    streamEvent({ type: "message_delta", usage: { ...usage, output_tokens: 9 } }),
    streamEvent({ type: "message_stop" }),
  );
  return messages;
}

export function resultSuccess(text: string): ClaudeAgentMessage {
  return asSdk({
    type: "result",
    subtype: "success",
    is_error: false,
    result: text,
    stop_reason: "end_turn",
    num_turns: 2,
    usage: USAGE,
  });
}

export function resultError(text: string, extra: Record<string, unknown> = {}): ClaudeAgentMessage {
  return asSdk({
    type: "result",
    subtype: "success",
    is_error: true,
    result: text,
    stop_reason: null,
    num_turns: 1,
    usage: USAGE,
    ...extra,
  });
}

export function rateLimitEvent(info: Record<string, unknown>): ClaudeAgentMessage {
  return asSdk({ type: "rate_limit_event", uuid: uuid(), session_id: "s1", rate_limit_info: info });
}

export interface FakeTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: unknown;
  readonly annotations?: { readOnlyHint?: boolean };
  readonly handler: ClaudeAgentMcpToolDefinition["handler"];
}

export interface FakeRun {
  readonly index: number;
  readonly options: ClaudeAgentQueryOptions;
  /** Isi pesan user pertama yang dikirim ke proses ini. */
  readonly firstContent: ClaudeAgentUserContent;
  readonly tools: ReadonlyMap<string, FakeTool>;
  /** Meniru CLI yang memanggil handler MCP; menunggu sampai ZCode memberi hasil. */
  callTool(name: string, args: Record<string, unknown>, toolUseId: string | undefined): ReturnType<FakeTool["handler"]>;
  /** Dipenuhi saat model menutup proses ini (`close()` atau abort). */
  readonly closed: Promise<void>;
}

export type FakeScript = (run: FakeRun) => AsyncGenerator<ClaudeAgentMessage>;

export class FakeClaude {
  readonly runs: FakeRun[] = [];
  private readonly closers: Array<() => void> = [];
  /** Tool terdaftar pada server MCP terakhir yang dibuat. */
  lastServerTools: FakeTool[] = [];
  serverCount = 0;

  constructor(private readonly scripts: FakeScript[]) {}

  readonly createSdkMcpServer: ClaudeAgentCreateSdkMcpServer = (options) => {
    this.serverCount += 1;
    this.lastServerTools = (options.tools ?? []) as unknown as FakeTool[];
    return { type: "sdk", name: options.name, instance: {} } as unknown as ReturnType<ClaudeAgentCreateSdkMcpServer>;
  };

  readonly query: ClaudeAgentQuery = ({ prompt, options }) => {
    const index = this.runs.length;
    const script = this.scripts[Math.min(index, this.scripts.length - 1)]!;
    const closed = Promise.withResolvers<void>();
    const tools = new Map(this.lastServerTools.map((tool) => [tool.name, tool]));
    const run: FakeRun = {
      index,
      options,
      get firstContent() {
        return firstContent;
      },
      tools,
      callTool: (name, args, toolUseId) => {
        const tool = tools.get(name);
        if (!tool) throw new Error(`fake: tool ${name} not registered`);
        return tool.handler(args, toolUseId === undefined ? {} : { _meta: { "claudecode/toolUseId": toolUseId } });
      },
      closed: closed.promise,
    };
    let firstContent: ClaudeAgentUserContent = [];
    // Ambil pesan user pertama dari antrean input (string atau iterable).
    const firstMessage = (async () => {
      if (typeof prompt === "string") return [{ type: "text" as const, text: prompt }];
      for await (const message of prompt) return message.message.content as ClaudeAgentUserContent;
      return [];
    })();
    this.runs.push(run);
    this.closers.push(() => closed.resolve());
    options.abortController?.signal.addEventListener("abort", () => closed.resolve(), { once: true });
    return {
      async *[Symbol.asyncIterator]() {
        firstContent = await firstMessage;
        yield* script(run);
      },
      close: () => closed.resolve(),
    };
  };
}

export function fakeDependencies(
  fake: FakeClaude,
  extra: Partial<ClaudeAgentModelDependencies> = {},
): ClaudeAgentModelDependencies {
  return {
    query: fake.query,
    createSdkMcpServer: fake.createSdkMcpServer,
    executable: "claude",
    cwd: os.tmpdir(),
    // Hanya memori: tes tidak boleh menulis ke folder data pengguna.
    checkpoints: new ClaudeAgentCheckpoints(),
    ...extra,
  };
}

export const noopLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  child: () => noopLogger,
};
