import { useEffect } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_CRITICAL,
  KEY_ENTER_COMMAND,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  type LexicalEditor,
} from "lexical";
import { isOffsetInPromptCodeBlock, parsePromptInline, parsePromptMarkdown } from "./grammar.js";
import {
  $getPromptCursor,
  $getPromptEditorText,
  $setPromptCursor,
  type PromptEditorSegment,
} from "./editorText.js";
import type { PromptBlock } from "./contract.js";

const HIGHLIGHT_MARKER = "prompt-md-marker";
const HIGHLIGHT_INLINE_CODE = "prompt-md-code";
const HIGHLIGHT_LIST_MARKER = "prompt-md-list";
// Kotak latar melebar sedikit ke luar area teks supaya teks tidak menempel di tepinya.
const BOX_BLEED_PX = 6;

function getSharedHighlight(name: string): Highlight | null {
  // Highlight API tidak ada di semua engine (web lama); composer tetap jalan tanpa dekorasi.
  if (typeof CSS === "undefined" || !CSS.highlights || typeof Highlight === "undefined") {
    return null;
  }
  let highlight = CSS.highlights.get(name);
  if (!highlight) {
    highlight = new Highlight();
    CSS.highlights.set(name, highlight);
  }
  return highlight;
}

function createDomRange(
  editor: LexicalEditor,
  segments: PromptEditorSegment[],
  start: number,
  end: number,
): Range | null {
  const range = document.createRange();
  const place = (offset: number, isStart: boolean): boolean => {
    const segment = isStart
      ? (segments.find((item) => offset >= item.start && offset < item.end) ??
        segments.find((item) => item.start >= offset))
      : segments.findLast((item) => item.start < offset || item.end <= offset);
    const element = segment && editor.getElementByKey(segment.key);
    if (!segment || !element) return false;
    const textNode = segment.kind === "text" ? element.firstChild : null;
    if (textNode instanceof Text) {
      const local = Math.min(Math.max(offset - segment.start, 0), textNode.length);
      if (isStart) range.setStart(textNode, local);
      else range.setEnd(textNode, local);
    } else if (segment.kind === "empty") {
      if (isStart) range.setStart(element, 0);
      else range.setEnd(element, element.childNodes.length);
    } else if (isStart) {
      range.setStartBefore(element);
    } else {
      range.setEndAfter(element);
    }
    return true;
  };
  return place(start, true) && place(end, false) ? range : null;
}

function registerComposerMarkdownDecoration(editor: LexicalEditor, root: HTMLElement): () => void {
  const host = root.parentElement;
  if (!host) return () => {};
  // Latar blok digambar di lapisan terpisah di belakang teks, supaya node Lexical tidak disentuh.
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.className = "pointer-events-none absolute overflow-hidden";
  host.insertBefore(layer, root);
  root.classList.add("relative");

  let ranges: [Highlight, Range][] = [];
  const clearRanges = () => {
    for (const [highlight, range] of ranges) highlight.delete(range);
    ranges = [];
  };

  const decorate = () => {
    const { text, segments } = editor.getEditorState().read($getPromptEditorText);
    clearRanges();
    const boxes: HTMLElement[] = [];
    // Lapisan menutup persis area input, sehingga kotak terpotong saat input di-scroll.
    layer.style.top = `${root.offsetTop}px`;
    layer.style.left = `${root.offsetLeft - BOX_BLEED_PX}px`;
    layer.style.width = `${root.offsetWidth + BOX_BLEED_PX * 2}px`;
    layer.style.height = `${root.offsetHeight}px`;

    const mark = (name: string, start: number, end: number) => {
      const highlight = getSharedHighlight(name);
      const range = highlight && createDomRange(editor, segments, start, end);
      if (!highlight || !range) return;
      highlight.add(range);
      ranges.push([highlight, range]);
    };
    const addBox = (start: number, end: number, className: string) => {
      const range = createDomRange(editor, segments, start, end);
      const rects = range ? Array.from(range.getClientRects()) : [];
      if (rects.length === 0) return;
      const origin = layer.getBoundingClientRect();
      // Rect teks hanya setinggi glyph; lebarkan setengah sisa line-height agar baris menyatu.
      const lineHeight = Number.parseFloat(getComputedStyle(root).lineHeight) || 0;
      const pad = Math.max(0, (lineHeight - rects[0]!.height) / 2);
      const top = Math.min(...rects.map((rect) => rect.top)) - pad;
      const bottom = Math.max(...rects.map((rect) => rect.bottom)) + pad;
      const box = document.createElement("div");
      box.className = `absolute inset-x-0 ${className}`;
      box.style.top = `${top - origin.top}px`;
      box.style.height = `${bottom - top}px`;
      boxes.push(box);
    };
    // Penanda "-" disembunyikan highlight; bullet digambar tepat di posisinya.
    const addBullet = (start: number) => {
      const rect = createDomRange(editor, segments, start, start + 1)?.getClientRects()[0];
      if (!rect) return;
      const origin = layer.getBoundingClientRect();
      const bullet = document.createElement("span");
      bullet.className = "absolute text-center text-brand";
      bullet.textContent = "•";
      bullet.style.top = `${rect.top - origin.top}px`;
      bullet.style.left = `${rect.left - origin.left - BOX_BLEED_PX}px`;
      bullet.style.width = `${rect.width}px`;
      bullet.style.lineHeight = `${rect.height}px`;
      boxes.push(bullet);
    };
    const markInline = (start: number, end: number) => {
      for (const part of parsePromptInline(text.slice(start, end))) {
        if (part.type !== "code") continue;
        const from = start + part.start;
        const to = start + part.end;
        mark(HIGHLIGHT_INLINE_CODE, from, to);
        mark(HIGHLIGHT_MARKER, from, from + part.fenceLength);
        mark(HIGHLIGHT_MARKER, to - part.fenceLength, to);
      }
    };

    const blocks = parsePromptMarkdown(text);
    // Atribut dipasang sebelum mengukur, karena indent daftar menggeser posisi teks.
    const listStarts = blocks.flatMap((block) =>
      block.type === "list" ? block.items.map((item) => item.start) : [],
    );
    for (const segment of segments) {
      if (segment.kind !== "text") continue;
      const element = editor.getElementByKey(segment.key);
      const inCode = blocks.some(
        (block) =>
          block.type === "code" &&
          segment.start >= block.start &&
          segment.end <= block.end &&
          text.slice(block.start, block.end).includes("\n"),
      );
      element?.toggleAttribute("data-md-code", inCode);
      // Garis ejaan tetap tergambar di bawah teks transparan, dan tidak berguna untuk kode.
      if (inCode) element?.setAttribute("spellcheck", "false");
      else element?.removeAttribute("spellcheck");
      element?.toggleAttribute(
        "data-md-list",
        listStarts.some((start) => start >= segment.start && start < segment.end),
      );
    }

    for (const block of blocks) {
      if (block.type === "code") {
        const openEnd = text.indexOf("\n", block.start);
        // Mode kode baru mulai setelah Enter; sebelum itu petiknya tetap terlihat.
        if (openEnd < 0) continue;
        addBox(block.start, block.end, "rounded-md border border-border-hover bg-background/80");
        // Seluruh baris pembuka disembunyikan: nama bahasa hanya header, bukan isi.
        mark(HIGHLIGHT_MARKER, block.start, openEnd);
        if (block.closeStart !== undefined) mark(HIGHLIGHT_MARKER, block.closeStart, block.end);
        continue;
      }
      if (block.type === "quote") {
        addBox(block.start, block.end, "rounded-r-md border-l-[3px] border-brand bg-brand/10");
        for (const start of block.markerStarts) mark(HIGHLIGHT_MARKER, start, start + 1);
      } else if (block.type === "list") {
        for (const item of block.items) {
          const end = item.start + item.marker.length;
          if (block.ordered) {
            mark(HIGHLIGHT_LIST_MARKER, item.start, end);
          } else {
            mark(HIGHLIGHT_MARKER, item.start, end);
            addBullet(item.start);
          }
        }
      }
      markInline(block.start, block.end);
    }

    layer.replaceChildren(...boxes);
  };

  let frame = 0;
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(decorate);
  };
  const unregisterUpdate = editor.registerUpdateListener(schedule);
  root.addEventListener("scroll", schedule, { passive: true });
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
  observer?.observe(root);
  schedule();

  return () => {
    cancelAnimationFrame(frame);
    unregisterUpdate();
    root.removeEventListener("scroll", schedule);
    observer?.disconnect();
    clearRanges();
    layer.remove();
  };
}

type CodeBlock = Extract<PromptBlock, { type: "code" }>;

function findCodeBlock(text: string, matches: (block: CodeBlock) => boolean): CodeBlock | undefined {
  return parsePromptMarkdown(text).find(
    (block): block is CodeBlock => block.type === "code" && matches(block),
  );
}

/** Enter di ujung pagar pembuka: baris isi kosong, pagar penutup, dan satu baris di bawahnya. */
function $openCodeMode(): boolean {
  const cursor = $getPromptCursor();
  const selection = $getSelection();
  if (!cursor || !$isRangeSelection(selection)) return false;
  const { text, offset } = cursor;
  if ((text[offset] ?? "\n") !== "\n") return false;
  const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
  const opening = findCodeBlock(
    text,
    (block) => block.start === lineStart && block.closeStart === undefined,
  );
  if (!opening || offset < opening.start + opening.fenceLength) return false;
  selection.insertLineBreak();
  const { key, offset: anchorOffset, type } = selection.anchor;
  const fence = text[opening.start]!.repeat(opening.fenceLength);
  selection.insertRawText(`\n${fence}${offset === text.length ? "\n" : ""}`);
  selection.anchor.set(key, anchorOffset, type);
  selection.focus.set(key, anchorOffset, type);
  return true;
}

/** Panah bawah di baris isi terakhir keluar ke bawah blok, melewati pagar penutup yang tersembunyi. */
function $exitCodeDown(): boolean {
  const cursor = $getPromptCursor();
  if (!cursor) return false;
  const { text, offset } = cursor;
  const block = findCodeBlock(text, (item) => offset >= item.start && offset <= item.end);
  if (block?.closeStart === undefined) return false;
  if (offset < block.closeStart && text.indexOf("\n", offset) + 1 !== block.closeStart) return false;
  if (block.end < text.length) return $setPromptCursor(block.end + 1);
  if (!$setPromptCursor(block.end)) return false;
  const selection = $getSelection();
  if ($isRangeSelection(selection)) selection.insertLineBreak();
  return true;
}

/** Panah atas tepat di bawah blok masuk ke baris isi terakhir. */
function $enterCodeUp(): boolean {
  const cursor = $getPromptCursor();
  if (!cursor) return false;
  const { text, offset } = cursor;
  const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
  const block = findCodeBlock(text, (item) => item.end + 1 === lineStart);
  return block?.closeStart === undefined ? false : $setPromptCursor(block.closeStart - 1);
}

/** Fungu (docs/fungu/composer-markdown.md): gaya markdown di composer + mode kode. */
export function ComposerMarkdownPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    let dispose = () => {};
    const unregisterRoot = editor.registerRootListener((root) => {
      dispose();
      dispose = root ? registerComposerMarkdownDecoration(editor, root) : () => {};
    });
    const unregisterEnter = editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        if (!event || event.isComposing || !editor.isEditable()) return false;
        if (event.ctrlKey || event.metaKey || event.altKey) return false;
        if ($openCodeMode()) {
          event.preventDefault();
          return true;
        }
        if (event.shiftKey) return false;
        const cursor = $getPromptCursor();
        const selection = $getSelection();
        if (!cursor || !$isRangeSelection(selection)) return false;
        if (!isOffsetInPromptCodeBlock(cursor.text, cursor.offset)) return false;
        event.preventDefault();
        selection.insertLineBreak();
        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
    const registerArrow = (command: typeof KEY_ARROW_DOWN_COMMAND, move: () => boolean) =>
      editor.registerCommand(
        command,
        (event) => {
          if (!event || !editor.isEditable()) return false;
          if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
          if (!move()) return false;
          event.preventDefault();
          return true;
        },
        COMMAND_PRIORITY_CRITICAL,
      );
    const unregisterDown = registerArrow(KEY_ARROW_DOWN_COMMAND, $exitCodeDown);
    const unregisterUp = registerArrow(KEY_ARROW_UP_COMMAND, $enterCodeUp);
    return () => {
      unregisterDown();
      unregisterUp();
      unregisterEnter();
      unregisterRoot();
      dispose();
    };
  }, [editor]);

  return null;
}
