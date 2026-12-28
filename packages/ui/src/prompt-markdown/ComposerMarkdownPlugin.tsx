import { useEffect } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_CRITICAL,
  KEY_ENTER_COMMAND,
  type LexicalEditor,
} from "lexical";
import { isOffsetInPromptCodeBlock, parsePromptInline, parsePromptMarkdown } from "./grammar.js";
import { $getPromptCursor, $getPromptEditorText, type PromptEditorSegment } from "./editorText.js";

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
    const monospace = new Set<string>();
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

    for (const block of parsePromptMarkdown(text)) {
      if (block.type === "code") {
        addBox(block.start, block.end, "rounded-md border border-border-hover bg-background/80");
        mark(HIGHLIGHT_MARKER, block.start, block.start + block.fenceLength);
        if (block.closeStart !== undefined) mark(HIGHLIGHT_MARKER, block.closeStart, block.end);
        for (const segment of segments) {
          if (segment.kind === "text" && segment.start >= block.start && segment.end <= block.end) {
            monospace.add(segment.key);
          }
        }
        continue;
      }
      if (block.type === "quote") {
        addBox(block.start, block.end, "rounded-r-md border-l-[3px] border-brand bg-brand/10");
        for (const start of block.markerStarts) mark(HIGHLIGHT_MARKER, start, start + 1);
      } else if (block.type === "list") {
        for (const item of block.items) {
          mark(HIGHLIGHT_LIST_MARKER, item.start, item.start + item.marker.length);
        }
      }
      markInline(block.start, block.end);
    }

    for (const segment of segments) {
      if (segment.kind !== "text") continue;
      editor
        .getElementByKey(segment.key)
        ?.toggleAttribute("data-md-code", monospace.has(segment.key));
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

/** Fungu (docs/fungu/composer-markdown.md): gaya markdown di composer + Enter di blok kode. */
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
        if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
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
    return () => {
      unregisterEnter();
      unregisterRoot();
      dispose();
    };
  }, [editor]);

  return null;
}
