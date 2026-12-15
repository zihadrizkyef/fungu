// ============================================================
// PROBE C0: pesan stream Claude Agent SDK -> stream part `LanguageModelV3` (paket `ai` v6)
// ============================================================
//
// Hanya teks dan thinking. Tool sengaja belum ada (itu C2). Konsep mengikuti
// `convert-claude-stream.ts` di opencode (hanya dibaca sebagai acuan, bukan salinan).

import type { ClaudeAgentMessage, ClaudeAgentUsage, LanguageModelV3 } from "./types.js";

export type ClaudeAgentStreamPart =
  Awaited<ReturnType<LanguageModelV3["doStream"]>>["stream"] extends ReadableStream<infer Part>
    ? Part
    : never;

type ClaudeAgentFinishReason = Extract<ClaudeAgentStreamPart, { type: "finish" }>["finishReason"];
type ClaudeAgentStreamUsage = Extract<ClaudeAgentStreamPart, { type: "finish" }>["usage"];

type BlockKind = "text" | "reasoning";

/** Kegagalan terminal dari `result` SDK; pemanggil memutuskan cara menampilkannya. */
export class ClaudeAgentRequestError extends Error {
  readonly isClaudeAgentRequestError = true;
  constructor(
    message: string,
    readonly apiStatus?: number,
  ) {
    super(message);
    this.name = "ClaudeAgentRequestError";
  }
}

interface UsageCounts {
  input: number;
  read: number;
  write: number;
  output: number;
}

/** Satu converter per request: menyimpan blok terbuka dan hitungan usage. */
export function createClaudeStreamConverter(): (
  message: ClaudeAgentMessage,
) => ClaudeAgentStreamPart[] {
  const blocks = new Map<number, BlockKind>();
  const counts: UsageCounts = { input: 0, read: 0, write: 0, output: 0 };
  let messageId = "";
  // Pesan asisten bertanda `error` (mis. rate_limit) adalah diagnostik, bukan jawaban.
  let assistantError: string | undefined;

  const blockId = (index: number) => `${messageId}:${index}`;

  return (message) => {
    const parts: ClaudeAgentStreamPart[] = [];
    if (message.type === "assistant" && message.parent_tool_use_id === null) {
      if (message.error) assistantError = message.error;
      return parts;
    }
    if (message.type === "stream_event" && message.parent_tool_use_id === null) {
      const event = message.event;
      switch (event.type) {
        case "message_start":
          messageId = event.message.id;
          mergeUsage(counts, event.message.usage);
          parts.push({ type: "response-metadata", id: messageId, modelId: event.message.model });
          break;
        case "content_block_start": {
          const block = event.content_block;
          if (block.type === "text") {
            blocks.set(event.index, "text");
            parts.push({ type: "text-start", id: blockId(event.index) });
            if (block.text) {
              parts.push({ type: "text-delta", id: blockId(event.index), delta: block.text });
            }
          } else if (block.type === "thinking") {
            blocks.set(event.index, "reasoning");
            parts.push({ type: "reasoning-start", id: blockId(event.index) });
            if (block.thinking) {
              parts.push({
                type: "reasoning-delta",
                id: blockId(event.index),
                delta: block.thinking,
              });
            }
          }
          break;
        }
        case "content_block_delta": {
          const delta = event.delta;
          if (delta.type === "text_delta" && delta.text) {
            parts.push({ type: "text-delta", id: blockId(event.index), delta: delta.text });
          } else if (delta.type === "thinking_delta" && delta.thinking) {
            parts.push({
              type: "reasoning-delta",
              id: blockId(event.index),
              delta: delta.thinking,
            });
          }
          break;
        }
        case "content_block_stop": {
          const kind = blocks.get(event.index);
          if (kind) parts.push({ type: `${kind}-end`, id: blockId(event.index) });
          blocks.delete(event.index);
          break;
        }
        case "message_delta":
          mergeUsage(counts, event.usage);
          break;
        case "message_stop":
          break;
      }
      return parts;
    }
    if (message.type === "result") {
      mergeUsage(counts, message.usage);
      const failure = resultFailure(message, assistantError);
      if (failure) parts.push({ type: "error", error: failure });
      parts.push({
        type: "finish",
        finishReason: finishReasonOf(message.stop_reason, failure !== undefined),
        usage: usageOf(counts),
      });
    }
    return parts;
  };
}

function resultFailure(
  message: Extract<ClaudeAgentMessage, { type: "result" }>,
  assistantError: string | undefined,
): ClaudeAgentRequestError | undefined {
  const status = message.api_error_status ?? undefined;
  const httpFailed = status !== undefined && status >= 400;
  if (message.subtype === "success" && !message.is_error && !httpFailed) return undefined;
  const text =
    message.subtype === "success" ? (message.result ?? "") : (message.errors ?? []).join("\n");
  const detail = text || assistantError || "Claude Agent could not finish its reply";
  return new ClaudeAgentRequestError(detail, status);
}

function finishReasonOf(stopReason: string | null | undefined, failed: boolean): ClaudeAgentFinishReason {
  const raw = stopReason ?? undefined;
  if (failed) return { unified: "error", raw };
  return { unified: stopReason === "max_tokens" ? "length" : "stop", raw };
}

function mergeUsage(counts: UsageCounts, usage: ClaudeAgentUsage | undefined): void {
  if (!usage) return;
  counts.input = Math.max(counts.input, usage.input_tokens ?? 0);
  counts.read = Math.max(counts.read, usage.cache_read_input_tokens ?? 0);
  counts.write = Math.max(counts.write, usage.cache_creation_input_tokens ?? 0);
  counts.output = Math.max(counts.output, usage.output_tokens ?? 0);
}

function usageOf(counts: UsageCounts): ClaudeAgentStreamUsage {
  return {
    inputTokens: {
      total: counts.input + counts.read + counts.write,
      noCache: counts.input,
      cacheRead: counts.read,
      cacheWrite: counts.write,
    },
    outputTokens: { total: counts.output, text: counts.output, reasoning: undefined },
  };
}
