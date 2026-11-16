/**
 * Pure parser for `claude -p --output-format stream-json` output (NDJSON).
 * Ported from legacy `app/src/main/agent/claude/parser.ts` (T-205).
 * No process or database access, so it is easy to test with fixtures.
 * Kind names are English (K-69); see the mapping table in docs/CLAUDE-CLI.md.
 */

/** Kind of an event after parsing. */
export type ClaudeEventKind =
  | "system"
  | "stream"
  | "text"
  | "thinking"
  | "tool_use"
  | "tool_result"
  | "user_message"
  /** A "user" message injected by the CLI itself (e.g. the body of a skill that was invoked), not typed by the user. */
  | "injected"
  | "result"
  | "quota"
  /** Not produced by this parser. Reserved for the runner (T-209/T-213) when a process fails. */
  | "error"
  | "other";

export interface ClaudeEvent {
  kind: ClaudeEventKind;
  /** The raw JSON object from the CLI, unchanged. */
  raw: Record<string, unknown>;
  /** Set when the event comes from a subagent. */
  parentToolId: string | null;
  /** `session_id` when the line has one. */
  sessionId: string | null;
  /** Model name, only on `system`/`init`. */
  model: string | null;
}

export type ParseResult = { ok: true; event: ClaudeEvent } | { ok: false; line: string };

type Obj = Record<string, unknown>;

const isObject = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** Type of each block in `message.content` (empty when content is a plain string). */
function blockTypes(raw: Obj): string[] {
  const message = raw.message;
  if (!isObject(message) || !Array.isArray(message.content)) return [];
  return message.content.map((b) => (isObject(b) && typeof b.type === "string" ? b.type : ""));
}

function kindOf(raw: Obj): ClaudeEventKind {
  switch (raw.type) {
    case "system":
      return "system";
    case "stream_event":
      return "stream";
    case "result":
      return "result";
    case "rate_limit_event":
      return "quota";
    case "assistant": {
      const blocks = blockTypes(raw);
      if (blocks.includes("tool_use")) return "tool_use";
      if (blocks.includes("text")) return "text";
      if (blocks.includes("thinking") || blocks.includes("redacted_thinking")) return "thinking";
      return "text";
    }
    case "user": {
      const blocks = blockTypes(raw);
      if (blocks.includes("tool_result")) return "tool_result";
      // A message typed by the user is stored by Fungu as `user_message` (string content).
      // A "user" message from the CLI stream with content blocks is an injection (e.g. a skill body, T-117).
      return blocks.length > 0 ? "injected" : "user_message";
    }
    default:
      return "other";
  }
}

/** One NDJSON line → event. Empty lines, non-JSON, and non-object JSON give `ok: false`. */
export function parseLine(line: string): ParseResult {
  const trimmed = line.trim();
  if (trimmed === "") return { ok: false, line };
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return { ok: false, line };
  }
  if (!isObject(value)) return { ok: false, line };

  const isInit = value.type === "system" && value.subtype === "init";
  return {
    ok: true,
    event: {
      kind: kindOf(value),
      raw: value,
      parentToolId: text(value.parent_tool_use_id),
      sessionId: text(value.session_id),
      model: isInit ? text(value.model) : null,
    },
  };
}

/**
 * Splits a byte stream into complete lines. A partial line at the end is held until
 * its `\n` arrives. `\r\n` is accepted. Call `rest()` when the stream ends.
 * Decode bytes to text with a streaming decoder (e.g. `TextDecoder` with `stream: true`)
 * so multi-byte characters split across chunks are not broken.
 */
export class LineSplitter {
  private held = "";

  push(chunk: string): string[] {
    const joined = this.held + chunk;
    const parts = joined.split("\n");
    this.held = parts.pop() ?? "";
    return parts.map((p) => (p.endsWith("\r") ? p.slice(0, -1) : p)).filter((p) => p.trim() !== "");
  }

  /** The last line without a closing `\n`, if any. */
  rest(): string | null {
    const s = this.held.trim();
    this.held = "";
    return s === "" ? null : s;
  }
}
