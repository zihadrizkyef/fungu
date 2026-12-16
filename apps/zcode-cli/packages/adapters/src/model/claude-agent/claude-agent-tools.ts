// ============================================================
// Tool ZCode untuk Claude lewat server MCP in-process (docs/fungu/claude-sebagai-model.md, C2)
// ============================================================
//
// Claude hanya melihat tool runtime ZCode, dibungkus sebagai satu server MCP in-process SDK.
// Panggilan tool TIDAK dijalankan di sini: handler MCP menahan panggilan (menunggu `Promise`)
// sampai runtime ZCode selesai mengeksekusinya (izin, mode Ask/Guarded/Full access ada di ZCode)
// dan hasilnya dikirim balik pada `doStream` berikutnya. Tool bawaan Claude tidak diaktifkan
// (`tools: []` + `permissionMode: "dontAsk"` + `allowedTools` hanya milik server ini).

import { createHash } from "node:crypto";
import { z } from "zod";
import type { McpServerConfig } from "@anthropic-ai/claude-agent-sdk";
import type { ClaudeToolResult, LanguageModelV3FunctionTool } from "./types.js";

export const CLAUDE_AGENT_MCP_SERVER_NAME = "fungu";
/** Awalan nama tool MCP seperti yang dilihat dan dipanggil Claude. */
export const CLAUDE_AGENT_TOOL_PREFIX = `mcp__${CLAUDE_AGENT_MCP_SERVER_NAME}__`;
/** Kunci meta MCP yang diisi `claude` dengan id `tool_use` pada setiap `tools/call`. */
const TOOL_USE_ID_META = "claudecode/toolUseId";
/** Batas nama tool API Anthropic (64) dikurangi awalan. */
const MCP_NAME_LIMIT = 64 - CLAUDE_AGENT_TOOL_PREFIX.length;

/** Nama tool MCP yang valid dan stabil untuk satu nama tool ZCode. */
export function mcpToolName(name: string): string {
  if (name.length <= MCP_NAME_LIMIT && /^[a-zA-Z0-9_-]+$/u.test(name)) return name;
  const hash = createHash("sha256").update(name).digest("hex").slice(0, 10);
  return `${name.replace(/[^a-zA-Z0-9_-]/gu, "_").slice(0, MCP_NAME_LIMIT - 11)}_${hash}`;
}

/** Penerjemah nama MCP lengkap (`mcp__fungu__x`) kembali ke nama tool ZCode; `undefined` bila bukan milik kita. */
export function createToolNameResolver(
  tools: readonly LanguageModelV3FunctionTool[],
): (mcpName: string) => string | undefined {
  const byMcpName = new Map(tools.map((tool) => [CLAUDE_AGENT_TOOL_PREFIX + mcpToolName(tool.name), tool.name]));
  return (mcpName) => byMcpName.get(mcpName);
}

interface Call {
  readonly result: PromiseWithResolvers<ClaudeToolResult>;
  /** Handler MCP sudah mengambil `promise`; hasil yang datang sesudahnya langsung dikonsumsi. */
  claimed: boolean;
}

/**
 * Panggilan tool yang ditahan, per proses `claude`. Id adalah `tool_use` id dari Claude. Urutan
 * kedatangan bebas: handler MCP bisa tiba sebelum stream melaporkan `tool_use`, dan hasil ZCode
 * bisa tiba sebelum handler dipanggil; entri dibuat oleh pihak yang datang lebih dulu.
 */
export class PendingToolCalls {
  private readonly calls = new Map<string, Call>();

  private entry(id: string): Call {
    let call = this.calls.get(id);
    if (!call) {
      call = { result: Promise.withResolvers<ClaudeToolResult>(), claimed: false };
      this.calls.set(id, call);
    }
    return call;
  }

  /** Dipanggil handler MCP; menunggu sampai ZCode memberi hasil. */
  call(id: string): Promise<ClaudeToolResult> {
    const call = this.entry(id);
    call.claimed = true;
    return call.result.promise.finally(() => this.calls.delete(id));
  }

  /** Stream melaporkan `tool_use` yang kita tawarkan: tandai sebagai menunggu hasil. */
  expect(id: string): void {
    this.entry(id);
  }

  resolve(id: string, result: ClaudeToolResult): void {
    this.entry(id).result.resolve(result);
  }

  /** Id yang masih menunggu hasil. */
  get size(): number {
    return this.calls.size;
  }

  /** Lepaskan semua handler yang masih menunggu (proses dimatikan atau dibatalkan). */
  cancelAll(message: string): void {
    for (const call of this.calls.values()) {
      call.result.resolve({ isError: true, content: [{ type: "text", text: message }] });
    }
    this.calls.clear();
  }
}

/** `createSdkMcpServer` dari SDK; disuntikkan agar tes bisa menangkap definisi tool dan memanggil handler-nya. */
export type ClaudeAgentCreateSdkMcpServer = (options: {
  name: string;
  version?: string;
  tools?: ClaudeAgentMcpToolDefinition[];
}) => McpServerConfig;

export interface ClaudeAgentMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: never;
  annotations?: { readOnlyHint?: boolean };
  _meta?: Record<string, unknown>;
  handler: (args: Record<string, unknown>, extra: unknown) => Promise<ClaudeToolResult>;
}

/**
 * Skema JSON tool -> skema zod milik SDK. Bila tidak bisa dikonversi, tool TETAP ditawarkan dengan
 * skema longgar dan skema aslinya ditaruh di deskripsi; validasi sebenarnya dilakukan runtime ZCode.
 * (Gagal menawarkan tool bukan alasan jatuh ke tool bawaan Claude.)
 */
function inputSchemaOf(tool: LanguageModelV3FunctionTool): { schema: unknown; description: string } {
  const description = tool.description ?? "";
  try {
    const schema = z.fromJSONSchema(tool.inputSchema as Parameters<typeof z.fromJSONSchema>[0]);
    if (schema.def.type === "object") return { schema, description };
  } catch {
    // jatuh ke skema longgar di bawah
  }
  return {
    schema: z.looseObject({}),
    description: `${description}\n\nInput JSON schema: ${JSON.stringify(tool.inputSchema)}`.trim(),
  };
}

export function readToolUseId(extra: unknown): string | undefined {
  const meta = (extra as { _meta?: Record<string, unknown> } | undefined)?._meta;
  const id = meta?.[TOOL_USE_ID_META];
  return typeof id === "string" && id !== "" ? id : undefined;
}

export interface CreateToolServerOptions {
  readonly createSdkMcpServer: ClaudeAgentCreateSdkMcpServer;
  readonly tools: readonly LanguageModelV3FunctionTool[];
  readonly pending: PendingToolCalls;
  /** `claude` memanggil tool tanpa id `tool_use`: protokol tidak bisa dipasangkan, request gagal. */
  readonly onProtocolError: (error: Error) => void;
}

/** Server MCP in-process berisi tool ZCode; handler hanya menahan panggilan di `pending`. */
export function createToolServer(options: CreateToolServerOptions): McpServerConfig {
  const definitions = options.tools.map((tool): ClaudeAgentMcpToolDefinition => {
    const { schema, description } = inputSchemaOf(tool);
    return {
      name: mcpToolName(tool.name),
      description,
      inputSchema: schema as never,
      // Bukan read-only: `claude` menjalankan tool non-read-only satu per satu.
      annotations: { readOnlyHint: false },
      _meta: { "anthropic/alwaysLoad": true, "anthropic/maxResultSizeChars": 500_000 },
      handler: async (_args, extra) => {
        const id = readToolUseId(extra);
        if (!id) {
          const error = new Error(
            "Claude Agent called a ZCode tool without its tool_use id; cannot pair the result",
          );
          options.onProtocolError(error);
          return { isError: true, content: [{ type: "text", text: error.message }] };
        }
        return options.pending.call(id);
      },
    };
  });
  return options.createSdkMcpServer({
    name: CLAUDE_AGENT_MCP_SERVER_NAME,
    version: "1.0.0",
    tools: definitions,
  });
}
