// ============================================================
// Pesan stream Claude Agent SDK -> stream part `LanguageModelV3` (paket `ai` v6)
// ============================================================
//
// Teks, thinking, tool ZCode yang ditahan, usage per langkah, dan kegagalan. Konsep mengikuti
// `convert-claude-stream.ts` di opencode (hanya dibaca sebagai acuan, bukan salinan).
//
// Satu converter per `doStream`. Satu "langkah" ZCode berakhir di salah satu dari dua tempat:
// batas tool (`message_stop` dari pesan API yang memanggil tool ZCode; proses `claude` tetap
// hidup menunggu hasilnya) atau `result` (giliran Claude selesai).

import { CLAUDE_AGENT_PROVIDER_ID } from "@zcode/shared/claude-cli";
import type { ClaudeChatErrorContext } from "@zcode/shared/claude-cli";
import { classifyClaudeAgentFailure, quotaContextOf } from "./claude-agent-error.js";
import type {
  ClaudeAgentMessage,
  ClaudeAgentRateLimitInfo,
  LanguageModelV3StreamPart,
} from "./types.js";

export type ClaudeAgentStreamPart = LanguageModelV3StreamPart;

type FinishPart = Extract<ClaudeAgentStreamPart, { type: "finish" }>;
type ClaudeAgentFinishReason = FinishPart["finishReason"];
type ClaudeAgentStreamUsage = FinishPart["usage"];
type ClaudeAgentFinishMetadata = FinishPart["providerMetadata"];

// Tipe `@anthropic-ai/sdk` jatuh ke `any` (paketnya tidak dipasang); bentuk yang dibaca dicatat di sini.
interface RawUsage {
  readonly input_tokens?: number | null;
  readonly cache_read_input_tokens?: number | null;
  readonly cache_creation_input_tokens?: number | null;
  readonly output_tokens?: number | null;
}
interface RawContentBlock {
  readonly type: string;
  readonly text?: string;
  readonly thinking?: string;
  readonly id?: string;
  readonly name?: string;
  readonly input?: unknown;
}
interface RawStreamEvent {
  readonly type: string;
  readonly index?: number;
  readonly message?: { readonly id: string; readonly model: string; readonly usage?: RawUsage };
  readonly content_block?: RawContentBlock;
  readonly delta?: { readonly type: string; readonly text?: string; readonly thinking?: string };
  readonly usage?: RawUsage;
}

type BlockKind = "text" | "reasoning";

/**
 * Penanda reasoning Claude Agent (C6). Thinking Claude tidak punya tanda tangan yang bisa diputar
 * ulang (terikat pada proses/prompt asal) dan Claude Agent sendiri tidak membacanya dari riwayat.
 * Tanpa penanda, adapter provider Anthropic mengirimnya dengan signature kosong dan server menolaknya.
 * `replayable: false` dibaca generik oleh `removeNonReplayableReasoning`
 * (reasoning-history-normalization.ts): blok ini hanya tampil di UI, tidak pernah dikirim ulang.
 */
const REASONING_METADATA: NonNullable<
  Extract<ClaudeAgentStreamPart, { type: "reasoning-start" }>["providerMetadata"]
> = { [CLAUDE_AGENT_PROVIDER_ID]: { replayable: false } };

export interface ClaudeToolCallRecord {
  readonly id: string;
  /** Nama tool ZCode (bukan nama MCP). */
  readonly name: string;
}

export interface ClaudeStreamConverterOptions {
  /** Nama MCP dari Claude -> nama tool ZCode; `undefined` = bukan tool yang kita tawarkan. */
  readonly resolveToolName?: (mcpName: string) => string | undefined;
}

export type ClaudeStepOutcome = "tools" | "result";

export interface ClaudeStreamConverter {
  /** Terjemahkan satu pesan SDK menjadi nol atau lebih stream part. */
  push(message: ClaudeAgentMessage): ClaudeAgentStreamPart[];
  /** Terisi begitu `finish` dikeluarkan; pembaca berhenti membaca saat ini terisi. */
  readonly outcome: ClaudeStepOutcome | undefined;
  /** Tool ZCode yang dikeluarkan pada langkah ini, urut. */
  readonly toolCalls: readonly ClaudeToolCallRecord[];
  /** Fakta kuota terakhir dari `rate_limit_event` (untuk klasifikasi error di luar converter). */
  readonly quota: ClaudeChatErrorContext | undefined;
}

interface UsageCounts {
  input: number;
  read: number;
  write: number;
  output: number;
}

/** Satu converter per request: menyimpan blok terbuka, usage per pesan API, dan tool yang dikeluarkan. */
export function createClaudeStreamConverter(
  options: ClaudeStreamConverterOptions = {},
): ClaudeStreamConverter {
  const blocks = new Map<number, BlockKind>();
  // Usage dihitung per id pesan API lalu dijumlahkan: satu langkah bisa memuat lebih dari satu panggilan.
  const usageByMessage = new Map<string, UsageCounts>();
  const streamed = new Set<string>();
  const emittedToolIds = new Set<string>();
  const toolCalls: ClaudeToolCallRecord[] = [];
  let messageId = "";
  let calledToolsInMessage = false;
  let outcome: ClaudeStepOutcome | undefined;
  let quota: ClaudeChatErrorContext | undefined;
  let rateLimit: ClaudeAgentRateLimitInfo | undefined;
  // Pesan asisten bertanda `error` (mis. rate_limit) adalah diagnostik, bukan jawaban.
  let assistantError: string | undefined;

  const blockId = (index: number) => `${messageId}:${index}`;

  const finishMetadata = (): ClaudeAgentFinishMetadata =>
    rateLimit
      ? ({
          [CLAUDE_AGENT_PROVIDER_ID]: { rateLimit },
        } as unknown as ClaudeAgentFinishMetadata)
      : undefined;

  const push = (message: ClaudeAgentMessage): ClaudeAgentStreamPart[] => {
    const parts: ClaudeAgentStreamPart[] = [];
    if (message.type === "rate_limit_event") {
      rateLimit = message.rate_limit_info;
      quota = quotaContextOf(message) ?? quota;
      return parts;
    }
    if (message.type === "assistant" && message.parent_tool_use_id === null) {
      if (message.error) {
        assistantError = message.error;
        return parts;
      }
      const content = (message.message.content ?? []) as readonly RawContentBlock[];
      mergeUsage(usageByMessage, message.message.id, message.message.usage as RawUsage | undefined);
      for (const block of content) {
        if (block.type !== "tool_use" || !block.id || !block.name) continue;
        const toolName = options.resolveToolName?.(block.name);
        // Tool yang tidak kita tawarkan dijawab Claude sendiri (error); giliran berlanjut tanpa ZCode.
        if (!toolName || emittedToolIds.has(block.id)) continue;
        emittedToolIds.add(block.id);
        calledToolsInMessage = true;
        toolCalls.push({ id: block.id, name: toolName });
        parts.push({
          type: "tool-call",
          toolCallId: block.id,
          toolName,
          input: JSON.stringify(block.input ?? {}),
        });
      }
      // Pesan asisten lengkap mengulang isi stream; dipakai hanya bila tidak ada yang di-stream.
      if (!streamed.has(message.message.id)) {
        for (let index = 0; index < content.length; index++) {
          const block = content[index]!;
          const id = `${message.uuid}:${index}`;
          if (block.type === "text" && block.text) {
            parts.push({ type: "text-start", id });
            parts.push({ type: "text-delta", id, delta: block.text });
            parts.push({ type: "text-end", id });
          } else if (block.type === "thinking" && block.thinking) {
            parts.push({ type: "reasoning-start", id, providerMetadata: REASONING_METADATA });
            parts.push({ type: "reasoning-delta", id, delta: block.thinking });
            parts.push({ type: "reasoning-end", id, providerMetadata: REASONING_METADATA });
          }
        }
      }
      return parts;
    }
    if (message.type === "stream_event" && message.parent_tool_use_id === null) {
      const event = message.event as RawStreamEvent;
      switch (event.type) {
        case "message_start":
          if (!event.message) break;
          messageId = event.message.id;
          calledToolsInMessage = false;
          streamed.add(messageId);
          mergeUsage(usageByMessage, messageId, event.message.usage);
          parts.push({ type: "response-metadata", id: messageId, modelId: event.message.model });
          break;
        case "content_block_start": {
          const block = event.content_block;
          const index = event.index ?? 0;
          if (!block) break;
          if (block.type === "text") {
            blocks.set(index, "text");
            parts.push({ type: "text-start", id: blockId(index) });
            if (block.text) parts.push({ type: "text-delta", id: blockId(index), delta: block.text });
          } else if (block.type === "thinking") {
            blocks.set(index, "reasoning");
            parts.push({
              type: "reasoning-start",
              id: blockId(index),
              providerMetadata: REASONING_METADATA,
            });
            if (block.thinking) {
              parts.push({ type: "reasoning-delta", id: blockId(index), delta: block.thinking });
            }
          }
          break;
        }
        case "content_block_delta": {
          const delta = event.delta;
          const index = event.index ?? 0;
          if (delta?.type === "text_delta" && delta.text) {
            parts.push({ type: "text-delta", id: blockId(index), delta: delta.text });
          } else if (delta?.type === "thinking_delta" && delta.thinking) {
            parts.push({ type: "reasoning-delta", id: blockId(index), delta: delta.thinking });
          }
          break;
        }
        case "content_block_stop": {
          const index = event.index ?? 0;
          const kind = blocks.get(index);
          if (kind === "reasoning") {
            parts.push({ type: "reasoning-end", id: blockId(index), providerMetadata: REASONING_METADATA });
          } else if (kind) {
            parts.push({ type: "text-end", id: blockId(index) });
          }
          blocks.delete(index);
          break;
        }
        case "message_delta":
          mergeUsage(usageByMessage, messageId, event.usage);
          break;
        case "message_stop":
          // Batas tool: langkah ZCode selesai di sini, proses `claude` menunggu hasil tool.
          if (calledToolsInMessage && outcome === undefined) {
            outcome = "tools";
            parts.push({
              type: "finish",
              finishReason: { unified: "tool-calls", raw: "tool_use" },
              usage: usageOf(usageByMessage),
              providerMetadata: finishMetadata(),
            });
          }
          break;
      }
      return parts;
    }
    if (message.type === "result" && outcome === undefined) {
      outcome = "result";
      // Tanpa usage per pesan (mis. gagal sebelum jawaban) pakai usage `result` sebagai cadangan.
      if (usageByMessage.size === 0) {
        mergeUsage(usageByMessage, "result", message.usage as RawUsage | undefined);
      }
      const failure = resultFailure(message, assistantError, quota);
      if (failure) parts.push({ type: "error", error: failure });
      parts.push({
        type: "finish",
        finishReason: finishReasonOf(message.stop_reason, failure !== undefined),
        usage: usageOf(usageByMessage),
        providerMetadata: finishMetadata(),
      });
    }
    return parts;
  };

  return {
    push,
    get outcome() {
      return outcome;
    },
    toolCalls,
    get quota() {
      return quota;
    },
  };
}

function resultFailure(
  message: Extract<ClaudeAgentMessage, { type: "result" }>,
  assistantError: string | undefined,
  quota: ClaudeChatErrorContext | undefined,
) {
  const status = (message as { api_error_status?: number | null }).api_error_status ?? undefined;
  const httpFailed = status !== undefined && status >= 400;
  if (message.subtype === "success" && !message.is_error && !httpFailed) return undefined;
  const text =
    message.subtype === "success" ? (message.result ?? "") : (message.errors ?? []).join("\n");
  return classifyClaudeAgentFailure({ text, assistantError, apiStatus: status, quota });
}

function finishReasonOf(
  stopReason: string | null | undefined,
  failed: boolean,
): ClaudeAgentFinishReason {
  const raw = stopReason ?? undefined;
  if (failed) return { unified: "error", raw };
  return { unified: stopReason === "max_tokens" ? "length" : "stop", raw };
}

function mergeUsage(
  byMessage: Map<string, UsageCounts>,
  id: string,
  usage: RawUsage | undefined,
): void {
  if (!usage) return;
  const counts = byMessage.get(id) ?? { input: 0, read: 0, write: 0, output: 0 };
  counts.input = Math.max(counts.input, usage.input_tokens ?? 0);
  counts.read = Math.max(counts.read, usage.cache_read_input_tokens ?? 0);
  counts.write = Math.max(counts.write, usage.cache_creation_input_tokens ?? 0);
  counts.output = Math.max(counts.output, usage.output_tokens ?? 0);
  byMessage.set(id, counts);
}

function usageOf(byMessage: ReadonlyMap<string, UsageCounts>): ClaudeAgentStreamUsage {
  const total: UsageCounts = { input: 0, read: 0, write: 0, output: 0 };
  for (const counts of byMessage.values()) {
    total.input += counts.input;
    total.read += counts.read;
    total.write += counts.write;
    total.output += counts.output;
  }
  return {
    inputTokens: {
      total: total.input + total.read + total.write,
      noCache: total.input,
      cacheRead: total.read,
      cacheWrite: total.write,
    },
    outputTokens: { total: total.output, text: total.output, reasoning: undefined },
  };
}
