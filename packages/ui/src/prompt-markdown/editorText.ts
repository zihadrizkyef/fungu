import {
  $getRoot,
  $getSelection,
  $isElementNode,
  $isLineBreakNode,
  $isRangeSelection,
  $isTextNode,
  type NodeKey,
} from "lexical";
import { isOffsetInPromptCode } from "./grammar.js";
import { $isPromptMentionNode } from "@/mentions/nodes/PromptMentionNode.js";

export interface PromptEditorSegment {
  key: NodeKey;
  kind: "text" | "node" | "empty";
  start: number;
  end: number;
}

/**
 * Fungu (docs/fungu/composer-markdown.md): teks composer beserta peta offset → node. Pemisah baris
 * sama dengan `$getPromptMarkdown`; chip mention diwakili satu karakter agar isinya tidak diparse.
 */
export function $getPromptEditorText(): { text: string; segments: PromptEditorSegment[] } {
  let text = "";
  const segments: PromptEditorSegment[] = [];
  const push = (key: NodeKey, kind: PromptEditorSegment["kind"], value: string) => {
    segments.push({ key, kind, start: text.length, end: text.length + value.length });
    text += value;
  };
  for (const [index, block] of $getRoot().getChildren().entries()) {
    if (index > 0) text += "\n\n";
    if (!$isElementNode(block) || block.isEmpty()) {
      push(block.getKey(), "empty", "");
      continue;
    }
    for (const child of block.getChildren()) {
      if ($isPromptMentionNode(child)) push(child.getKey(), "node", "\uFFFC");
      else if ($isLineBreakNode(child)) push(child.getKey(), "node", "\n");
      else push(child.getKey(), $isTextNode(child) ? "text" : "node", child.getTextContent());
    }
  }
  return { text, segments };
}

/** Offset kursor pada teks `$getPromptEditorText`; `null` bila tidak ada kursor tunggal. */
export function $getPromptCursor(): { text: string; offset: number } | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;
  const { text, segments } = $getPromptEditorText();
  const { anchor } = selection;
  if (anchor.type === "text") {
    const segment = segments.find((item) => item.key === anchor.key);
    return segment ? { text, offset: segment.start + anchor.offset } : null;
  }
  const element = anchor.getNode();
  if (!$isElementNode(element)) return null;
  const child = element.getChildAtIndex(anchor.offset);
  const before = element.getChildAtIndex(anchor.offset - 1);
  const key = (child ?? before)?.getKey() ?? element.getKey();
  const segment = segments.find((item) => item.key === key);
  return segment ? { text, offset: child ? segment.start : segment.end } : null;
}

export function $isPromptCursorInCode(): boolean {
  const cursor = $getPromptCursor();
  return cursor !== null && isOffsetInPromptCode(cursor.text, cursor.offset);
}
