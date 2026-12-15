// ============================================================
// Tipe minimal untuk SDK Claude Agent (probe C0; docs/fungu/claude-sebagai-model.md).
// ============================================================
//
// Modul ini menerima fungsi `query` lewat injeksi dan hanya mendeklarasikan subset pesan yang
// dibaca. Bentuknya mengikuti SDK 0.3.347 (`sdk.d.ts`). Dependensi SDK sudah ada sejak C1
// (`@zcode/adapters`, lihat `sdk-loader.ts`); C2 mengganti tipe tangan ini dengan tipe resmi
// SDK (`SDKMessage`, `Options`) bersamaan dengan fitur tool.

/** Pesan `system` subtype `init` — membawa sumber kredensial yang dipakai CLI. */
import type { LanguageModel } from "ai";

export interface ClaudeAgentSystemInitMessage {
  readonly type: "system";
  readonly subtype: "init";
  readonly session_id: string;
  readonly model: string;
  /** `none` = login OAuth langganan (bukan API key). Lihat tipe `ApiKeySource` di SDK. */
  readonly apiKeySource: string;
  readonly tools?: readonly string[];
}

export interface ClaudeAgentStreamEventMessage {
  readonly type: "stream_event";
  readonly parent_tool_use_id: string | null;
  readonly event: ClaudeAgentRawEvent;
}

/** Event mentah Anthropic Messages API yang diteruskan SDK (`includePartialMessages`). */
export type ClaudeAgentRawEvent =
  | {
      readonly type: "message_start";
      readonly message: { readonly id: string; readonly model: string; readonly usage?: ClaudeAgentUsage };
    }
  | {
      readonly type: "content_block_start";
      readonly index: number;
      readonly content_block: { readonly type: string; readonly text?: string; readonly thinking?: string };
    }
  | {
      readonly type: "content_block_delta";
      readonly index: number;
      readonly delta: { readonly type: string; readonly text?: string; readonly thinking?: string };
    }
  | { readonly type: "content_block_stop"; readonly index: number }
  | { readonly type: "message_delta"; readonly usage?: ClaudeAgentUsage }
  | { readonly type: "message_stop" };

export interface ClaudeAgentUsage {
  readonly input_tokens?: number | null;
  readonly cache_read_input_tokens?: number | null;
  readonly cache_creation_input_tokens?: number | null;
  readonly output_tokens?: number | null;
}

export interface ClaudeAgentAssistantMessage {
  readonly type: "assistant";
  readonly parent_tool_use_id: string | null;
  readonly uuid: string;
  readonly session_id: string;
  readonly error?: string;
  readonly message: { readonly id: string; readonly usage?: ClaudeAgentUsage };
}

export interface ClaudeAgentResultMessage {
  readonly type: "result";
  readonly subtype: string;
  readonly is_error?: boolean;
  readonly result?: string;
  readonly errors?: readonly string[];
  readonly stop_reason?: string | null;
  readonly api_error_status?: number | null;
  readonly usage?: ClaudeAgentUsage;
}

export interface ClaudeAgentOtherMessage {
  readonly type: "user" | "rate_limit_event" | "tool_progress" | "auth_status" | "keep_alive";
}

export type ClaudeAgentMessage =
  | ClaudeAgentSystemInitMessage
  | ClaudeAgentStreamEventMessage
  | ClaudeAgentAssistantMessage
  | ClaudeAgentResultMessage
  | ClaudeAgentOtherMessage;

/** Subset `Options` SDK yang dipakai probe. */
export interface ClaudeAgentQueryOptions {
  readonly pathToClaudeCodeExecutable: string;
  readonly env: Record<string, string | undefined>;
  readonly cwd: string;
  readonly model: string;
  readonly systemPrompt: string;
  readonly settingSources: readonly string[];
  readonly settings: { readonly disableAllHooks: boolean };
  /** `initialize` = setting lewat stdin, bukan argv (butuh Claude Code >= 2.1.327); SDK 0.3.347 memperingatkan bila kosong. */
  readonly settingsDelivery: "initialize";
  readonly strictMcpConfig: boolean;
  readonly skills: readonly string[];
  /** `[]` mematikan seluruh tool bawaan Claude Code. */
  readonly tools: readonly string[];
  readonly permissionMode: "dontAsk";
  readonly persistSession: boolean;
  readonly includePartialMessages: boolean;
  readonly verbatimPrompts: boolean;
  readonly maxTurns: number;
  readonly abortController: AbortController;
}

export interface ClaudeAgentQueryHandle extends AsyncIterable<ClaudeAgentMessage> {
  close?(): void;
}

/** Bentuk `query()` dari SDK, disuntikkan supaya modul ini tidak bergantung pada paketnya. */
export type ClaudeAgentQuery = (params: {
  readonly prompt: string;
  readonly options: ClaudeAgentQueryOptions;
}) => ClaudeAgentQueryHandle;

// ------------------------------------------------------------
// Tipe spesifikasi `ai` v6, diturunkan dari `LanguageModel` supaya tidak perlu menambah
// dependensi `@ai-sdk/provider` (keputusan C1: tidak ditambah, cukup turunan dari `ai`). `ai` 6.0.193 menerima `specificationVersion` "v3".
// ------------------------------------------------------------
export type LanguageModelV3 = Extract<LanguageModel, { specificationVersion: "v3" }>;
export type LanguageModelV3CallOptions = Parameters<LanguageModelV3["doStream"]>[0];
