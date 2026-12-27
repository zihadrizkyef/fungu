import { $getSelection, $isRangeSelection, $isTextNode } from "lexical";
import { $isPromptCursorInCode } from "@/prompt-markdown/index.js";
export function getCurrentTextNodeSelection() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
    return null;
  }

  const anchor = selection.anchor;
  if (anchor.type !== "text") {
    return null;
  }

  const node = anchor.getNode();
  if (!$isTextNode(node)) {
    return null;
  }

  // Fungu: di dalam kode tidak ada trigger mention (docs/fungu/composer-markdown.md).
  if ($isPromptCursorInCode()) return null;

  const text = node.getTextContent();
  return {
    selection,
    node,
    cursorOffset: anchor.offset,
    nodeKey: node.getKey(),
    text,
    textAfterCursor: text.slice(anchor.offset),
    textBeforeCursor: text.slice(0, anchor.offset),
  };
}
