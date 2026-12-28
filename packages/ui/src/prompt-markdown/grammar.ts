import type { PromptBlock, PromptInlinePart, PromptListItem } from "./contract.js";

// Pagar kode hanya sah di kolom pertama baris.
const FENCE_OPEN_PATTERN = /^(`{3,}(?=[^`]*$)|~{3,})(.*)$/;
const QUOTE_PATTERN = /^ {0,3}>[ \t]?/;
const LIST_PATTERN = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/;
// Link dicocokkan lebih dulu agar backtick di dalam label/tujuan mention tidak memotongnya.
const INLINE_PATTERN =
  /\[(?:\.|[^\\]])*\]\((?:<(?:\.|[^>])*?>|(?:\.|[^)])*)\)|(?<!`)(`+)(?!`)([^\n]*?[^`\n])\1(?!`)/g;

export function parsePromptMarkdown(text: string): PromptBlock[] {
  const lines = text.split("\n");
  const starts: number[] = [];
  lines.reduce((offset, line) => {
    starts.push(offset);
    return offset + line.length + 1;
  }, 0);
  const endOf = (index: number) => starts[index]! + lines[index]!.length;

  const blocks: PromptBlock[] = [];
  let textFrom = -1;
  const flushText = (until: number) => {
    if (textFrom < 0) return;
    blocks.push({
      type: "text",
      start: starts[textFrom]!,
      end: endOf(until - 1),
      text: lines.slice(textFrom, until).join("\n"),
    });
    textFrom = -1;
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index]!;
    const fence = FENCE_OPEN_PATTERN.exec(line);
    if (fence) {
      flushText(index);
      const marker = fence[1]!;
      const closing = new RegExp(`^${marker[0]}{${marker.length},}[ \t]*$`);
      let close = index + 1;
      while (close < lines.length && !closing.test(lines[close]!)) close += 1;
      const closed = close < lines.length;
      const last = closed ? close : lines.length - 1;
      blocks.push({
        type: "code",
        start: starts[index]!,
        end: endOf(last),
        language: fence[2]!.trim(),
        content: lines.slice(index + 1, close).join("\n"),
        fenceLength: marker.length,
        ...(closed ? { closeStart: starts[close]! } : {}),
      });
      index = last + 1;
      continue;
    }

    if (QUOTE_PATTERN.test(line)) {
      flushText(index);
      const first = index;
      const inner: string[] = [];
      const markerStarts: number[] = [];
      for (; index < lines.length && QUOTE_PATTERN.test(lines[index]!); index += 1) {
        inner.push(lines[index]!.replace(QUOTE_PATTERN, ""));
        markerStarts.push(starts[index]! + lines[index]!.indexOf(">"));
      }
      blocks.push({
        type: "quote",
        start: starts[first]!,
        end: endOf(index - 1),
        text: inner.join("\n"),
        markerStarts,
      });
      continue;
    }

    if (LIST_PATTERN.test(line)) {
      flushText(index);
      const first = index;
      const items: PromptListItem[] = [];
      const ordered = /^[ \t]*\d/.test(line);
      const indents: number[] = [];
      for (; index < lines.length; index += 1) {
        const current = lines[index]!;
        const match = LIST_PATTERN.exec(current);
        if (match) {
          // Daftar berpoin dan bernomor di level teratas adalah dua daftar terpisah.
          if (!match[1] && /\d/.test(match[2]!) !== ordered) break;
          const indent = match[1]!.length;
          while (indents.length > 0 && indent < indents.at(-1)!) indents.pop();
          if (indents.length === 0 || indent > indents.at(-1)!) indents.push(indent);
          items.push({
            depth: indents.length - 1,
            marker: match[2]!,
            text: match[3]!,
            start: starts[index]! + indent,
          });
        } else if (/^[ \t]+\S/.test(current) && !FENCE_OPEN_PATTERN.test(current.trimStart())) {
          items.at(-1)!.text += `\n${current.trim()}`;
        } else {
          break;
        }
      }
      blocks.push({ type: "list", start: starts[first]!, end: endOf(index - 1), ordered, items });
      continue;
    }

    if (textFrom < 0) textFrom = index;
    index += 1;
  }
  flushText(lines.length);
  return blocks;
}

export function parsePromptInline(text: string): PromptInlinePart[] {
  const parts: PromptInlinePart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const fence = match[1];
    if (!fence) continue;
    if (match.index > cursor) parts.push({ type: "text", text: text.slice(cursor, match.index) });
    cursor = match.index + match[0].length;
    parts.push({
      type: "code",
      text: match[2]!,
      start: match.index,
      end: cursor,
      fenceLength: fence.length,
    });
  }
  if (cursor < text.length) parts.push({ type: "text", text: text.slice(cursor) });
  return parts;
}

/** Kursor berada di isi blok kode: setelah pagar pembuka dan sebelum baris pagar penutup. */
export function isOffsetInPromptCodeBlock(text: string, offset: number): boolean {
  return parsePromptMarkdown(text).some(
    (block) =>
      block.type === "code" &&
      offset >= block.start + block.fenceLength &&
      (block.closeStart === undefined || offset < block.closeStart),
  );
}

export function isOffsetInPromptCode(text: string, offset: number): boolean {
  if (isOffsetInPromptCodeBlock(text, offset)) return true;
  return parsePromptInline(text).some(
    (part) => part.type === "code" && offset > part.start && offset < part.end,
  );
}
