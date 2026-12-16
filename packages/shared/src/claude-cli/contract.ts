/**
 * Public contract of the Fungu claude-cli domain module (docs/claude-subscription.md).
 * Pure types for reading `claude -p --output-format stream-json` and the subscription view.
 * No token, email, or account data ever enters these types.
 */

/** Pseudo provider id for Claude subscription models in `modelSelection.providerId`. */
export const CLAUDE_CLI_PROVIDER_ID = "claude-cli";

/**
 * Provider id of Claude as a plain model inside the ZCode agent (docs/fungu/claude-sebagai-model.md).
 * Unlike `claude-cli` this is NOT an external engine: it is a `LanguageModel` run by the ZCode
 * runtime, so it never goes through the external-engine registry.
 */
export const CLAUDE_AGENT_PROVIDER_ID = "claude-agent";

/**
 * The only product name allowed in UI and docs for that provider. Anthropic's Agent SDK branding
 * rules forbid "Claude Code" / "Claude Code Agent" as the name of a third-party product or feature.
 */
export const CLAUDE_AGENT_DISPLAY_NAME = "Claude Agent";

/** Effort the Claude CLI uses when none is passed; the composer shows the same default. */
export const DEFAULT_CLAUDE_EFFORT = "medium";

/** Login state from `claude auth status` (only `loggedIn` / `loginExpiresAt` are read). */
export type ClaudeCliLoginStatus = "logged-in" | "expired" | "logged-out" | "unknown";

/** State of the `claude` binary on the user's machine. */
export type ClaudeCliStatus =
  | { installed: false; reason: "not-found" | "failed" }
  | { installed: true; version: string | null; login: ClaudeCliLoginStatus };

/** One Claude model as reported by the CLI `initialize` response. */
export interface ClaudeCliModel {
  /** Value for `--model` / `set_model` (alias or full id, e.g. `haiku`, `claude-opus-4-8`). */
  value: string;
  /** Display name, e.g. "Opus 4.8". */
  label: string;
  /** Short description from the CLI, may be empty. */
  description: string;
  /** Supported effort levels; empty = the model has no effort control. */
  effortLevels: string[];
}

/** Model list for settings and composer. `cli` = from `initialize`; `fallback` = built-in aliases. */
export interface ClaudeCliModelList {
  source: "cli" | "fallback";
  models: ClaudeCliModel[];
}

/** One subscription usage-limit window (5-hour or weekly) from `rate_limit_event`. */
export interface ClaudeQuotaWindow {
  /** Utilization clamped to 0–100 (the CLI reports 0–1). Higher = closer to the limit. */
  usedPercent: number;
  /** When the window resets (ISO 8601); `null` when the CLI did not send a reset time. */
  resetAt: string | null;
}

/**
 * Subscription quota snapshot from the latest `rate_limit_event` (docs/fungu/kuota-claude.md).
 * Percentage facts only — no token, email, or account data.
 */
export interface ClaudeQuotaSnapshot {
  /** `allowed`, `allowed_warning`, or `rejected` (exhausted) as sent by the CLI. */
  status: string;
  fiveHour: ClaudeQuotaWindow | null;
  sevenDay: ClaudeQuotaWindow | null;
  /** When this event was received (ISO 8601). */
  updatedAt: string;
}

/** Kind of a parsed stream-json line. */
export type ClaudeEventKind =
  | "system"
  | "stream"
  | "text"
  | "thinking"
  | "tool_use"
  | "tool_result"
  | "user_message"
  | "injected"
  | "result"
  | "quota"
  | "other";

export interface ClaudeEvent {
  kind: ClaudeEventKind;
  /** The raw JSON object from the CLI, unchanged. */
  raw: Record<string, unknown>;
  /** Set when the event comes from a subagent. */
  parentToolId: string | null;
  /** `session_id` when the line has one. */
  sessionId: string | null;
}

export type ClaudeParseResult = { ok: true; event: ClaudeEvent } | { ok: false; line: string };

/** End of a turn, read from the `result` line. */
export interface ClaudeTurnResult {
  success: boolean;
  subtype: string;
  stopReason: string | null;
  /** Error text when the turn failed (truncated). */
  error: string | null;
  costUsd: number | null;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
  };
  /**
   * Context window (tokens) of the main model for this turn, read from
   * `result.modelUsage[*].contextWindow`. `null` when the CLI did not report one.
   */
  contextWindow: number | null;
}

/** Streamed text / thinking delta from `stream_event content_block_delta`. */
export interface ClaudeStreamDelta {
  kind: "text" | "thinking";
  text: string;
}

/** Options for the long-lived chat process arguments. */
export interface ClaudeChatArgsOptions {
  resumeSessionId?: string | null;
  model?: string | null;
  effort?: string | null;
  permissionMode?: string | null;
  /** Server MCP yang diblokir lewat `--settings deniedMcpServers` (lihat `mcp.ts`). */
  deniedMcpServers?: readonly string[];
}

/** Answer to a `can_use_tool` control request. */
export interface ClaudePermissionAnswer {
  behavior: "allow" | "deny";
  /** Tool input to run with (the original input when the user did not edit it). */
  updatedInput?: unknown;
  updatedPermissions?: unknown[];
  message?: string;
}

/**
 * Subscription limit info for the retry/continue policy carried by the CLI
 * `rate_limit_event` line (docs/fungu/claude-quota-continue.md). `resetAt` is epoch ms.
 */
export interface ClaudeQuotaInfo {
  resetAt: number | null;
  limit: ClaudeQuotaLimit;
  status: "allowed" | "allowed_warning" | "rejected" | "unknown";
}

/** Limit mana yang paling menahan giliran (dipakai label banner dan polling). */
export type ClaudeQuotaLimit = "five_hour" | "weekly" | "opus" | "unknown";
