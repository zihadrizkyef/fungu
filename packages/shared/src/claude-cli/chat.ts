/**
 * Pure parts of the Claude chat runtime: CLI arguments, stdin lines, child env, and reading
 * streamed deltas and the end-of-turn marker from stream-json. No process or file access.
 */
import { CHAT_IMAGE_HINT } from "../chat-image-hint/index.js";
import type {
  ClaudeChatArgsOptions,
  ClaudePermissionAnswer,
  ClaudeQuotaSnapshot,
  ClaudeQuotaWindow,
  ClaudeQuotaLimit,
  ClaudeStreamDelta,
  ClaudeTurnResult,
} from "./contract.js";
import {
  claudeQuotaWindowFromText,
  isClaudeQuotaLimitText,
  parseClaudeQuotaReset,
} from "./quota.js";
import { claudeDeniedMcpSettings } from "./mcp.js";

/** Generic session-store entry type that stores the Claude `session_id` (no schema change). */
export const CLAUDE_SESSION_ENTRY_TYPE = "fungu:claude-session-id";

/** Interaction id prefix for permission requests answered by the `claude` process. */
export const CLAUDE_INTERACTION_PREFIX = "claude:";

const DROPPED_ENV: ReadonlySet<string> = new Set([
  "CLAUDECODE",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
]);

/**
 * Arguments for one long-lived chat process. Never `--bare` (it bypasses the subscription
 * login). `--verbose` is required for stream-json with `-p`; `--include-partial-messages`
 * gives text deltas; `--permission-prompt-tool stdio` routes permission prompts to stdin/stdout.
 */
export function buildClaudeChatArgs(options: ClaudeChatArgsOptions = {}): string[] {
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--input-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--permission-prompt-tool",
    "stdio",
    "--append-system-prompt",
    CHAT_IMAGE_HINT,
  ];
  if (options.permissionMode) args.push("--permission-mode", options.permissionMode);
  if (options.resumeSessionId) args.push("--resume", options.resumeSessionId);
  if (options.model) args.push("--model", options.model);
  if (options.effort) args.push("--effort", options.effort);
  const deniedMcp = claudeDeniedMcpSettings(options.deniedMcpServers ?? []);
  if (deniedMcp) args.push("--settings", deniedMcp);
  return args;
}

/**
 * Composer mode → Claude CLI permission mode. `null` = don't send the flag: `claude -p`
 * without a mode starts in Manual (`default`), which matches "Ask before changes" — never
 * full access. Alias cases mirror `normalizePersistedSessionMode` (packages/services) so
 * persisted legacy mode ids resolve to the same semantics.
 */
export function claudePermissionModeFromSessionMode(
  mode: string | null | undefined,
): string | null {
  switch (typeof mode === "string" ? mode.trim() : "") {
    case "build":
    case "default":
      // Bug 根因：之前只透传 plan，Ask before changes 不发 flag，依赖 CLI 默认行为；
      // 显式 default 才能跨 CLI 版本钉住语义（2.1.302 前 -p 默认并非 Manual）。
      return "default";
    case "plan":
    case "read-only":
    case "read_only":
      return "plan";
    // guarded（Autonomous mode）= "Ask when there's risk": jalankan tanpa izin rutin,
    // classifier Claude menahan aksi yang tidak selaras dengan permintaan user. Itu
    // semantik `auto`; `acceptEdits` hanya membebaskan edit file sehingga setiap perintah
    // shell sepele (npm, node, git) tetap memunculkan kartu izin — keluhan "Autonomous
    // masih minta izin hal sepele". Verified 2026-12: acceptEdits → can_use_tool untuk
    // `node -e`, `auto` → langsung jalan; `auto` juga sah lewat set_permission_mode.
    case "guarded":
    case "auto":
      return "auto";
    case "acceptEdits":
    case "accept_edits":
    case "accept-edits":
    case "autoEdit":
    case "auto_edit":
    case "auto-edit":
    case "edit":
      return "acceptEdits";
    case "dontAsk":
      return "dontAsk";
    case "yolo":
    case "bypassPermissions":
    case "full-access":
    case "full_access":
    case "agent-full-access":
    case "agent_full_access":
      return "bypassPermissions";
    default:
      return null;
  }
}

/** `true` when both modes describe the same CLI state (`null` ≡ CLI default). */
export function sameClaudePermissionMode(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  return (a ?? "default") === (b ?? "default");
}

/**
 * Entering `bypassPermissions` mid-session is refused by the CLI (`bypass_not_launched`:
 * "session was not launched with --dangerously-skip-permissions"), so a switch into it needs
 * a respawn with the flag; every other transition works via `set_permission_mode`.
 */
export function shouldRespawnForClaudePermissionMode(
  current: string | null | undefined,
  target: string | null | undefined,
): boolean {
  return (
    (target ?? "default") === "bypassPermissions" && (current ?? "default") !== "bypassPermissions"
  );
}

/**
 * Child env: drops variables that make `claude` think it runs inside another session
 * (`CLAUDE_CODE_*`, `CLAUDECODE`) and API keys that would move billing off the subscription.
 * Names are compared case-insensitively (Windows).
 */
export function sanitizeClaudeChatEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) continue;
    const upper = name.toUpperCase();
    if (upper.startsWith("CLAUDE_CODE_") || DROPPED_ENV.has(upper)) continue;
    result[name] = value;
  }
  return result;
}

/** Attachment forwarded as a content block (images as base64, others as a text reference). */
export interface ClaudeMessageAttachment {
  type?: string;
  path?: string;
  content?: string;
  filename?: string;
  mimeType?: string;
}

/** One user message = one JSON line on stdin. */
export function claudeUserMessageLine(
  text: string,
  attachments: readonly ClaudeMessageAttachment[] = [],
): string {
  if (attachments.length === 0) {
    return `${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`;
  }
  const blocks: Array<Record<string, unknown>> = [{ type: "text", text }];
  for (const item of attachments) {
    const mime = item.mimeType ?? "";
    const dataUrl =
      typeof item.content === "string" ? /^data:([^;,]+);base64,(.*)$/s.exec(item.content) : null;
    if (item.type === "image" && dataUrl) {
      blocks.push({
        type: "image",
        source: {
          type: "base64",
          media_type: dataUrl[1] ?? (mime.startsWith("image/") ? mime : "image/png"),
          data: dataUrl[2],
        },
      });
      continue;
    }
    if (item.type === "pdf" && dataUrl) {
      blocks.push({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: dataUrl[2] },
      });
      continue;
    }
    // 原因：没有内联内容时（普通文件、URI 未还原）只给名字，Claude 无法读取。
    // 有本地路径就把路径给 Claude，它可以用 Read 工具自己打开。
    const name = item.filename ?? item.path ?? "file";
    const path = item.path && !/^(data|artifact|zcode-artifact):/i.test(item.path) ? item.path : "";
    blocks.push({
      type: "text",
      text: path && path !== name ? `[Attachment: ${name} — ${path}]` : `[Attachment: ${name}]`,
    });
  }
  return `${JSON.stringify({ type: "user", message: { role: "user", content: blocks } })}\n`;
}

/** `control_request` line on stdin. */
export function claudeControlRequestLine(
  requestId: string,
  request: Record<string, unknown>,
): string {
  return `${JSON.stringify({ type: "control_request", request_id: requestId, request })}\n`;
}

/** Answer to `can_use_tool`. `request_id` must echo the request. */
export function claudePermissionResponseLine(
  requestId: string,
  answer: ClaudePermissionAnswer,
): string {
  const body: Record<string, unknown> = { behavior: answer.behavior };
  if (answer.updatedPermissions && answer.updatedPermissions.length > 0) {
    body.updatedPermissions = answer.updatedPermissions;
  }
  // The CLI validates `updatedInput` on allow; echo the original tool input when given.
  if (answer.behavior === "allow" && answer.updatedInput !== undefined) {
    body.updatedInput = answer.updatedInput;
  }
  if (answer.behavior === "deny") {
    body.message =
      answer.message ?? "The user denied this tool. Do not retry without a new reason.";
  }
  return `${JSON.stringify({
    type: "control_response",
    response: { subtype: "success", request_id: requestId, response: body },
  })}\n`;
}

/** Error answer to an unsupported `control_request`, so the CLI does not wait forever. */
export function claudeControlErrorLine(requestId: string, message: string): string {
  return `${JSON.stringify({
    type: "control_response",
    response: { subtype: "error", request_id: requestId, error: message },
  })}\n`;
}

/** Text / thinking delta from `stream_event content_block_delta`; other events give `null`. */
export function readClaudeStreamDelta(raw: Record<string, unknown>): ClaudeStreamDelta | null {
  if (raw.type !== "stream_event") return null;
  const event = raw.event;
  if (typeof event !== "object" || event === null) return null;
  const e = event as { type?: unknown; delta?: unknown };
  if (e.type !== "content_block_delta" || typeof e.delta !== "object" || e.delta === null) {
    return null;
  }
  const delta = e.delta as { type?: unknown; text?: unknown; thinking?: unknown };
  if (delta.type === "text_delta" && typeof delta.text === "string") {
    return { kind: "text", text: delta.text };
  }
  if (delta.type === "thinking_delta" && typeof delta.thinking === "string") {
    return { kind: "thinking", text: delta.thinking };
  }
  return null;
}

const MAX_ERROR_LENGTH = 500;

/** One `rate_limit_event` window (`utilization` 0–1, `resetsAt` unix seconds) → quota window. */
function claudeQuotaWindow(raw: unknown): ClaudeQuotaWindow | null {
  if (typeof raw !== "object" || raw === null) return null;
  const window = raw as Record<string, unknown>;
  if (typeof window.utilization !== "number" || !Number.isFinite(window.utilization)) return null;
  const usedPercent = Math.max(0, Math.min(100, Math.round(window.utilization * 100)));
  const resetAt =
    typeof window.resetsAt === "number" && Number.isFinite(window.resetsAt)
      ? new Date(window.resetsAt * 1000).toISOString()
      : null;
  return { usedPercent, resetAt };
}

/**
 * Subscription quota from the `rate_limit_event` line (docs/fungu/kuota-claude.md): the 5-hour
 * and weekly windows live under `rate_limit_info.unifiedWindows`. `null` when the event carries
 * no recognizable window, so callers keep the previous quota instead of clearing it.
 * `receivedAt` is the ISO timestamp the line arrived; passing it keeps this function pure.
 */
export function readClaudeQuota(
  raw: Record<string, unknown>,
  receivedAt: string,
): ClaudeQuotaSnapshot | null {
  if (raw.type !== "rate_limit_event") return null;
  const info = raw.rate_limit_info;
  if (typeof info !== "object" || info === null) return null;
  const infoRecord = info as Record<string, unknown>;
  const windows = infoRecord.unifiedWindows;
  if (typeof windows !== "object" || windows === null) return null;
  const windowRecord = windows as Record<string, unknown>;
  const fiveHour = claudeQuotaWindow(windowRecord.five_hour);
  const sevenDay = claudeQuotaWindow(windowRecord.seven_day);
  if (fiveHour === null && sevenDay === null) return null;
  return {
    status: typeof infoRecord.status === "string" ? infoRecord.status : "allowed",
    fiveHour,
    sevenDay,
    updatedAt: receivedAt,
  };
}

/**
 * Context window of the turn's main model from `result.modelUsage[*].contextWindow`.
 * A turn can list auxiliary models (subagents); the main model is the one that consumed the
 * most input, so its window wins instead of a name/alias guess. `null` when not reported.
 */
function claudeContextWindowFromModelUsage(modelUsage: unknown): number | null {
  if (typeof modelUsage !== "object" || modelUsage === null) return null;
  let bestInputTokens = -1;
  let bestContextWindow: number | null = null;
  for (const entry of Object.values(modelUsage as Record<string, unknown>)) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const contextWindow = record.contextWindow;
    if (
      typeof contextWindow !== "number" ||
      !Number.isFinite(contextWindow) ||
      contextWindow <= 0
    ) {
      continue;
    }
    const inputTokens = ["inputTokens", "cacheReadInputTokens", "cacheCreationInputTokens"]
      .map((key) => record[key])
      .reduce<number>((sum, value) => sum + (typeof value === "number" ? value : 0), 0);
    if (inputTokens > bestInputTokens) {
      bestInputTokens = inputTokens;
      bestContextWindow = contextWindow;
    }
  }
  return bestContextWindow;
}

/**
 * Ukuran konteks dari SATU panggilan API: `message.usage` pada baris `assistant`. Berbeda dari
 * `result.usage` yang menjumlahkan semua panggilan dalam giliran (satu giliran agentik bisa puluhan
 * panggilan, tiap panggilan membaca ulang cache yang sama), angka ini adalah isi jendela konteks
 * yang sebenarnya dilihat model. `null` bila baris bukan `assistant` atau tak membawa usage.
 */
export function readClaudeAssistantCallUsage(
  raw: Record<string, unknown>,
): ClaudeTurnResult["usage"] | null {
  if (raw.type !== "assistant") return null;
  const message = raw.message;
  if (typeof message !== "object" || message === null) return null;
  const usage = (message as { usage?: unknown }).usage;
  if (typeof usage !== "object" || usage === null) return null;
  const record = usage as Record<string, unknown>;
  const num = (key: string): number =>
    typeof record[key] === "number" && Number.isFinite(record[key]) ? (record[key] as number) : 0;
  return {
    inputTokens: num("input_tokens"),
    outputTokens: num("output_tokens"),
    cacheReadTokens: num("cache_read_input_tokens"),
    cacheWriteTokens: num("cache_creation_input_tokens"),
  };
}

/** End-of-turn marker: the `result` line. `system` lines after it do not end the turn. */
export function readClaudeTurnResult(raw: Record<string, unknown>): ClaudeTurnResult | null {
  if (raw.type !== "result") return null;
  const subtype = typeof raw.subtype === "string" ? raw.subtype : "";
  const isError = raw.is_error === true;
  const text = typeof raw.result === "string" ? raw.result : null;
  const usageRaw =
    typeof raw.usage === "object" && raw.usage !== null
      ? (raw.usage as Record<string, unknown>)
      : {};
  const num = (key: string): number =>
    typeof usageRaw[key] === "number" ? (usageRaw[key] as number) : 0;
  const errors = Array.isArray(raw.errors)
    ? raw.errors.filter((e): e is string => typeof e === "string").join("\n")
    : "";
  return {
    success: !isError && subtype === "success",
    subtype,
    stopReason: typeof raw.stop_reason === "string" ? raw.stop_reason : null,
    error:
      isError || subtype !== "success"
        ? (text ?? (errors || subtype)).slice(0, MAX_ERROR_LENGTH)
        : null,
    costUsd: typeof raw.total_cost_usd === "number" ? raw.total_cost_usd : null,
    usage: {
      inputTokens: num("input_tokens"),
      outputTokens: num("output_tokens"),
      cacheReadTokens: num("cache_read_input_tokens"),
      cacheWriteTokens: num("cache_creation_input_tokens"),
    },
    contextWindow: claudeContextWindowFromModelUsage(raw.modelUsage),
  };
}

/** Error code shown on the chat error card. */
export type ClaudeChatErrorCode =
  | "fungu.claude.loginRequired"
  | "fungu.claude.cliNotFound"
  | "fungu.claude.processExited"
  | "fungu.claude.quotaExhausted"
  | "fungu.claude.error";

/** Fakta kuota dari `rate_limit_event` terakhir (docs/fungu/claude-quota-continue.md). */
export interface ClaudeChatErrorContext {
  /** Epoch ms reset dari event CLI, dipakai bila teks `result` tidak memuatnya. */
  quotaResetAt?: number | null;
  /** Jenis batas dari `rateLimitType` event, dipakai bila teks error tidak menyebutkannya. */
  quotaLimit?: ClaudeQuotaLimit | null;
  /** CLI menyatakan limit sedang menahan giliran (`status: "rejected"`). */
  quotaRejected?: boolean;
}

function quotaWindowLabel(window: ClaudeQuotaLimit): string | null {
  switch (window) {
    case "five_hour":
      return "5-hour";
    case "weekly":
      return "weekly";
    case "opus":
      return "Opus";
    default:
      return null;
  }
}

/**
 * Maps raw CLI error text to a code and a friendly message.
 *
 * Batas langganan Claude dipisahkan dari error generik supaya renderer bisa menawarkan
 * "lanjutkan otomatis saat kuota kembali". Pesan memuat ISO waktu reset (sumber parse UI)
 * saat waktunya diketahui; tanpa itu, teks mentah tetap dipakai apa adanya.
 */
export function classifyClaudeChatError(
  text: string,
  context: ClaudeChatErrorContext = {},
): { code: ClaudeChatErrorCode; message: string } {
  const message = text.trim();
  if (
    /oauth|failed to authenticate|could not be refreshed|logged out|not logged in|\/login/i.test(
      message,
    )
  ) {
    return {
      code: "fungu.claude.loginRequired",
      message: "Claude is not logged in. Press Login Claude, sign in in the browser, then retry.",
    };
  }
  if (/enoent|command not found|is not recognized/i.test(message)) {
    return {
      code: "fungu.claude.cliNotFound",
      message: "Claude CLI is not installed. Install Claude Code, then retry.",
    };
  }
  if (/exit code|exited with code|sigterm|sigkill/i.test(message)) {
    return { code: "fungu.claude.processExited", message: `Claude process stopped: ${message}` };
  }
  const quotaResetAt = parseClaudeQuotaReset(message) ?? context.quotaResetAt ?? null;
  if (
    isClaudeQuotaLimitText(message) ||
    (context.quotaRejected === true && quotaResetAt !== null)
  ) {
    const textWindow = claudeQuotaWindowFromText(message);
    const window = textWindow === "unknown" ? (context.quotaLimit ?? "unknown") : textWindow;
    const label = quotaWindowLabel(window);
    const resetText =
      quotaResetAt === null ? "" : ` Resets at ${new Date(quotaResetAt).toISOString()}.`;
    return {
      code: "fungu.claude.quotaExhausted",
      message: `Claude usage limit reached${label ? ` (${label} limit)` : ""}.${resetText}`,
    };
  }
  return {
    code: "fungu.claude.error",
    message: message === "" ? "Claude could not answer. Try again." : message.slice(0, 500),
  };
}
