/**
 * Pembacaan tool call ACP yang sama untuk semua mesin (docs/fungu/mesin-luar-agnostik.md).
 * Sumber nama tool beda per mesin (ada yang menaruhnya di field top-level, ada yang di
 * `_meta`), jadi ekstraksi nama adalah hook engine (`AcpStreamPort.toolInfo`); bentuk info
 * yang dipakai hook, pembaca field ACP standar (`rawInput`/`locations`/`diff`) dan pembacaan
 * teks hasil tool generik dan hidup di sini.
 */

export interface AcpToolInfo {
  /** Nama tool menurut mesinnya (mis. nama lowercase atau `_meta.toolName`). */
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
