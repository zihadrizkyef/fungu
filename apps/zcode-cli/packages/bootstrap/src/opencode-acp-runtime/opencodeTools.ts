/**
 * Pure mapping of opencode ACP tool calls onto the tool names and input shapes the Fungu UI
 * already renders for the ZCode/Claude tools (`Read`, `Edit`, `Write`, `Bash`, `Grep`, ...).
 * Paths in `rawInput` may be relative; they are resolved against the session working directory.
 */
import { resolve } from "node:path";

const READ_ONLY_TOOLS: ReadonlySet<string> = new Set(["Read", "Grep", "Glob", "LS", "WebFetch"]);

export function isReadOnlyOpencodeTool(tool: string): boolean {
  return READ_ONLY_TOOLS.has(tool);
}

export interface AcpToolInfo {
  kind?: string;
  title?: string;
  rawInput?: Record<string, unknown>;
  locations?: readonly string[];
  /** `session/request_permission` diff content, when present. */
  diff?: { path: string; oldText: string | null; newText: string } | null;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const firstString = (record: Record<string, unknown>, keys: readonly string[]): string | undefined => {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value !== "") return value;
  }
  return undefined;
};

/** Reads a `rawInput`-like value: only plain objects count. */
export function readRawInput(value: unknown): Record<string, unknown> {
  return asRecord(value);
}

/** Reads ACP `locations` (`[{path}]`) into a path list. */
export function readLocations(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const path = asRecord(entry).path;
    return typeof path === "string" ? [path] : [];
  });
}

/** Reads the first `diff` item of ACP tool content. */
export function readDiff(content: unknown): AcpToolInfo["diff"] {
  if (!Array.isArray(content)) return null;
  for (const entry of content) {
    const item = asRecord(entry);
    if (item.type !== "diff" || typeof item.path !== "string") continue;
    return {
      path: item.path,
      oldText: typeof item.oldText === "string" ? item.oldText : null,
      newText: typeof item.newText === "string" ? item.newText : "",
    };
  }
  return null;
}

/** Fungu tool name + normalized input for one ACP tool call. */
export function normalizeOpencodeTool(
  info: AcpToolInfo,
  workingDirectory: string,
): { tool: string; input: Record<string, unknown> } {
  const raw = info.rawInput ?? {};
  const kind = info.kind;
  const title = (info.title ?? "").trim();
  const rawPath =
    info.diff?.path ??
    firstString(raw, ["filePath", "file_path", "path", "file"]) ??
    info.locations?.[0];
  const filePath =
    rawPath !== undefined && kind !== "execute" ? resolve(workingDirectory, rawPath) : undefined;

  if (kind === "execute") {
    const command = firstString(raw, ["command", "cmd"]);
    return { tool: "Bash", input: { ...raw, command: command ?? title } };
  }
  if (kind === "edit" || info.diff) {
    // An empty old text (new file) is "no old text", not a replacement of the empty string.
    const diffOld = info.diff?.oldText ? info.diff.oldText : undefined;
    const oldString = firstString(raw, ["oldString", "old_string"]) ?? diffOld;
    const newString = firstString(raw, ["newString", "new_string"]) ?? info.diff?.newText;
    const content = firstString(raw, ["content"]);
    // `write` (new file or full rewrite) has no old text; `edit`/`patch` replaces a snippet.
    const isWrite =
      title.toLowerCase() === "write" ||
      (oldString === undefined && (content !== undefined || info.diff?.oldText === ""));
    if (isWrite) {
      return {
        tool: "Write",
        input: {
          ...raw,
          ...(filePath ? { file_path: filePath } : {}),
          content: content ?? newString ?? "",
        },
      };
    }
    return {
      tool: "Edit",
      input: {
        ...raw,
        ...(filePath ? { file_path: filePath } : {}),
        ...(oldString !== undefined ? { old_string: oldString } : {}),
        ...(newString !== undefined ? { new_string: newString } : {}),
      },
    };
  }
  if (kind === "read") {
    return { tool: "Read", input: { ...raw, ...(filePath ? { file_path: filePath } : {}) } };
  }
  if (kind === "search") {
    const lowered = title.toLowerCase();
    const tool = lowered.includes("glob")
      ? "Glob"
      : lowered === "list" || lowered === "ls"
        ? "LS"
        : "Grep";
    return { tool, input: { ...raw, ...(filePath ? { path: filePath } : {}) } };
  }
  if (kind === "fetch") {
    const url = firstString(raw, ["url"]);
    return { tool: "WebFetch", input: { ...raw, ...(url ? { url } : {}) } };
  }
  return {
    tool: title || kind || "tool",
    input: { ...raw, ...(filePath ? { file_path: filePath } : {}) },
  };
}

/** Text of an ACP tool result: text content items joined, diffs summarized. */
export function readToolResultText(content: unknown, rawOutput: unknown): string {
  const parts: string[] = [];
  if (Array.isArray(content)) {
    for (const entry of content) {
      const item = asRecord(entry);
      if (item.type === "content") {
        const inner = asRecord(item.content);
        if (typeof inner.text === "string") parts.push(inner.text);
      } else if (item.type === "diff" && typeof item.path === "string") {
        parts.push(`Edited ${item.path}`);
      }
    }
  }
  if (parts.length > 0) return parts.join("\n");
  if (typeof rawOutput === "string") return rawOutput;
  const output = asRecord(rawOutput);
  return firstString(output, ["output", "error", "message"]) ?? "";
}
