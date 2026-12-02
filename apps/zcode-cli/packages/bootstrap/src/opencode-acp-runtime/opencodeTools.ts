/**
 * Pure mapping of opencode ACP tool calls onto the tool names and input shapes the Fungu UI
 * already renders for the ZCode/Claude tools (`Read`, `Edit`, `Write`, `Bash`, `Grep`, ...).
 *
 * v2.4.3 (Temuan T0): `tool_call`/`tool_call_update` carry the lowercase `name` (`read`, `write`,
 * `edit`, `execute`, ...) and `rawInput` uses a **relative** `path` (`read` = `{path}`,
 * `write` = `{path, content}`) instead of the old `file_path`/`old_string` assumption. Paths in
 * `rawInput` are resolved against the session working directory; `locations[].path` from opencode
 * is already absolute (resolving an absolute path is a no-op).
 */
import { resolve } from "node:path";

const READ_ONLY_TOOLS: ReadonlySet<string> = new Set(["Read", "Grep", "Glob", "LS", "WebFetch"]);

export function isReadOnlyOpencodeTool(tool: string): boolean {
  return READ_ONLY_TOOLS.has(tool);
}

export interface AcpToolInfo {
  /** opencode's lowercase tool name (v2.4.3), e.g. `read`, `write`, `edit`, `execute`. */
  name?: string;
  /** ACP category: `read` / `edit` / `execute` / `search` / `fetch` / ... */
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

/**
 * The token used to pick the Fungu tool. v2.4.3 `name` is authoritative; `kind` is the fallback
 * for peers/older versions that only fill the category, and `title` is the last resort.
 */
function toolToken(info: AcpToolInfo): string {
  const name = (info.name ?? "").trim().toLowerCase();
  if (name !== "") return name;
  return (info.kind ?? "").trim().toLowerCase();
}

/** Fungu tool name + normalized input for one ACP tool call. */
export function normalizeOpencodeTool(
  info: AcpToolInfo,
  workingDirectory: string,
): { tool: string; input: Record<string, unknown> } {
  const raw = info.rawInput ?? {};
  const token = toolToken(info);
  const kind = (info.kind ?? "").trim().toLowerCase();
  const title = (info.title ?? "").trim();
  const rawPath =
    info.diff?.path ??
    firstString(raw, ["filePath", "file_path", "path", "file"]) ??
    info.locations?.[0];
  const filePath =
    rawPath !== undefined && token !== "execute" && kind !== "execute"
      ? resolve(workingDirectory, rawPath)
      : undefined;

  if (token === "execute" || token === "bash" || token === "shell" || kind === "execute") {
    const command = firstString(raw, ["command", "cmd"]);
    return { tool: "Bash", input: { ...raw, command: command ?? title } };
  }

  if (token === "write") {
    return {
      tool: "Write",
      input: {
        ...raw,
        ...(filePath ? { file_path: filePath } : {}),
        content: firstString(raw, ["content"]) ?? info.diff?.newText ?? "",
      },
    };
  }

  if (token === "edit" || kind === "edit" || info.diff) {
    // An empty old text (new file) is "no old text", not a replacement of the empty string.
    const diffOld = info.diff?.oldText ? info.diff.oldText : undefined;
    const oldString = firstString(raw, ["oldString", "old_string", "oldText"]) ?? diffOld;
    const newString =
      firstString(raw, ["newString", "new_string", "newText"]) ?? info.diff?.newText;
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

  if (token === "read" || kind === "read") {
    return { tool: "Read", input: { ...raw, ...(filePath ? { file_path: filePath } : {}) } };
  }

  if (token === "search" || token === "grep" || token === "glob" || token === "list" || kind === "search") {
    const lowered = `${token} ${title.toLowerCase()}`;
    const tool = lowered.includes("glob")
      ? "Glob"
      : lowered.includes("list") || lowered.includes("ls ")
        ? "LS"
        : "Grep";
    return { tool, input: { ...raw, ...(filePath ? { path: filePath } : {}) } };
  }

  if (token === "fetch" || token === "webfetch" || token === "web_fetch" || kind === "fetch") {
    const url = firstString(raw, ["url"]);
    return { tool: "WebFetch", input: { ...raw, ...(url ? { url } : {}) } };
  }

  return {
    tool: title || info.name || info.kind || "tool",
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
