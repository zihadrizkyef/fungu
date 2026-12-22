// ============================================================
// Tipe modul Claude Agent (docs/fungu/claude-sebagai-model.md)
// ============================================================
//
// Sejak C2 memakai tipe resmi SDK (`Options`, `SDKMessage`, `SDKUserMessage`). Modul ini tetap
// menerima fungsi `query` lewat injeksi (tes menyuntik tiruan); `typeof sdk.query` dari SDK
// asli memenuhi bentuk `ClaudeAgentQuery` apa adanya.
//
// Catatan: tipe `@anthropic-ai/sdk` (mis. `BetaMessage`, event stream mentah) jatuh ke `any`
// karena paket itu tidak dipasang (keputusan C1), jadi bentuk yang dibaca konverter dideklarasikan
// sendiri di `convert-claude-stream.ts`.

import type { LanguageModel } from "ai";
import type {
  Options,
  SDKMessage,
  SDKRateLimitInfo,
  SDKUserMessage,
} from "@anthropic-ai/claude-agent-sdk";

export type ClaudeAgentQueryOptions = Options;
export type ClaudeAgentMessage = SDKMessage;
export type ClaudeAgentUserMessage = SDKUserMessage;
export type ClaudeAgentRateLimitInfo = SDKRateLimitInfo;

/** Blok konten pesan user ke Claude. Tipe resmi `MessageParam` jatuh ke `any`, jadi dideklarasikan di sini. */
export type ClaudeContentBlock =
  | {
      readonly type: "text";
      readonly text: string;
      /** Titik cache prompt; TTL harus sama dengan milik `claude` (lihat `ENABLE_PROMPT_CACHING_1H`). */
      readonly cache_control?: { readonly type: "ephemeral"; readonly ttl: "1h" };
    }
  | {
      readonly type: "image";
      readonly source: {
        readonly type: "base64";
        readonly media_type: string;
        readonly data: string;
      };
    };
export type ClaudeAgentUserContent = readonly ClaudeContentBlock[];

/** Hasil tool untuk Claude (bentuk `CallToolResult` MCP, subset yang dipakai). */
export interface ClaudeToolResult {
  [key: string]: unknown;
  // Larik mutable dan anggota tanpa `readonly`: `CallToolResult` MCP meminta bentuk itu.
  content: Array<
    { type: "text"; text: string } | { type: "image"; data: string; mimeType: string }
  >;
  readonly isError: boolean;
}

/** Satu proses `claude` yang sedang berjalan (hasil `query()`). */
export interface ClaudeAgentQueryHandle extends AsyncIterable<SDKMessage> {
  /** Menutup input dan membunuh proses `claude`. */
  close?(): void;
}

/** Bentuk `query()` dari SDK, disuntikkan supaya modul ini tidak bergantung pada paketnya. */
export type ClaudeAgentQuery = (params: {
  readonly prompt: string | AsyncIterable<SDKUserMessage>;
  readonly options: Options;
}) => ClaudeAgentQueryHandle;

// ------------------------------------------------------------
// Tipe spesifikasi `ai` v6, diturunkan dari `LanguageModel` supaya tidak perlu menambah
// dependensi `@ai-sdk/provider` (keputusan C1: tidak ditambah, cukup turunan dari `ai`).
// `ai` 6.0.193 menerima `specificationVersion` "v3".
// ------------------------------------------------------------
export type LanguageModelV3 = Extract<LanguageModel, { specificationVersion: "v3" }>;
export type LanguageModelV3CallOptions = Parameters<LanguageModelV3["doStream"]>[0];
export type LanguageModelV3Prompt = LanguageModelV3CallOptions["prompt"];
export type LanguageModelV3Message = LanguageModelV3Prompt[number];
export type LanguageModelV3StreamPart =
  Awaited<ReturnType<LanguageModelV3["doStream"]>>["stream"] extends ReadableStream<infer Part>
    ? Part
    : never;
export type LanguageModelV3GenerateResult = Awaited<ReturnType<LanguageModelV3["doGenerate"]>>;
export type LanguageModelV3Warning = LanguageModelV3GenerateResult["warnings"][number];

type ToolOrNever = NonNullable<LanguageModelV3CallOptions["tools"]>[number];
/** Tool ZCode yang ditawarkan ke model (bukan tool buatan provider). */
export type LanguageModelV3FunctionTool = Extract<ToolOrNever, { type: "function" }>;

type MessageOf<Role extends LanguageModelV3Message["role"]> = Extract<
  LanguageModelV3Message,
  { role: Role }
>;
export type LanguageModelV3ToolResultPart = Extract<
  MessageOf<"tool">["content"][number],
  { type: "tool-result" }
>;
export type LanguageModelV3ToolResultOutput = LanguageModelV3ToolResultPart["output"];
export type LanguageModelV3FilePart = Extract<
  MessageOf<"user">["content"][number],
  { type: "file" }
>;
