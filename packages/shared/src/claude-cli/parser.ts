/**
 * Pure parser for `claude -p --output-format stream-json` NDJSON output.
 * Ported from the archived Fungu parser (branch arsip/fungu-2026-11-24).
 */
import type { ClaudeEventKind, ClaudeParseResult } from "./contract.js";

type Obj = Record<string, unknown>;

const isObject = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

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
      // String content = typed by the user; content blocks = injected by the CLI (e.g. skill body).
      return blocks.length > 0 ? "injected" : "user_message";
    }
    default:
      return "other";
  }
}

/** One NDJSON line → event. Empty lines, non-JSON, and non-object JSON give `ok: false`. */
export function parseClaudeLine(line: string): ClaudeParseResult {
  const trimmed = line.trim();
  if (trimmed === "") return { ok: false, line };
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return { ok: false, line };
  }
  if (!isObject(value)) return { ok: false, line };
  return {
    ok: true,
    event: {
      kind: kindOf(value),
      raw: value,
      parentToolId: nonEmpty(value.parent_tool_use_id),
      sessionId: nonEmpty(value.session_id),
    },
  };
}

/**
 * Splits decoded text chunks into complete lines; a trailing partial line is held until its
 * `\n` arrives. Call `rest()` when the stream ends.
 */
export class ClaudeLineSplitter {
  private held = "";

  push(chunk: string): string[] {
    const parts = (this.held + chunk).split("\n");
    this.held = parts.pop() ?? "";
    return parts
      .map((p) => (p.endsWith("\r") ? p.slice(0, -1) : p))
      .filter((p) => p.trim() !== "");
  }

  rest(): string | null {
    const s = this.held.trim();
    this.held = "";
    return s === "" ? null : s;
  }
}
