import {
  $getCharacterOffsets,
  $createLineBreakNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isTextNode,
  type LexicalNode,
  type RangeSelection,
} from "lexical";
import { isOffsetInPromptCode } from "@/prompt-markdown/index.js";
import { parseMentionMarkdown } from "@/mentions/mentionMarkdown.js";
import {
  $createPromptMentionNode,
  $isPromptMentionNode,
} from "@/mentions/nodes/PromptMentionNode.js";

/** 编辑器文本用于光标；业务输出显式读取 canonical，不能覆写 TextNode 文本语义。 */
export function $getPromptMarkdown(node: LexicalNode = $getRoot()): string {
  if ($isPromptMentionNode(node)) return node.getMarkdown();
  if (!$isElementNode(node)) return node.getTextContent();
  const children = node.getChildren();
  return children
    .map(
      (child, index) =>
        $getPromptMarkdown(child) +
        ($isElementNode(child) && !child.isInline() && index < children.length - 1 ? "\n\n" : ""),
    )
    .join("");
}

/** 与 Lexical RangeSelection 的段落/端点规则一致，仅将实际选中的 token 换为 canonical。 */
export function $getPromptSelectionMarkdown(selection: RangeSelection): string {
  if (selection.isCollapsed()) return "";
  const nodes = selection.getNodes();
  const [anchorOffset, focusOffset] = $getCharacterOffsets(selection);
  const forward = selection.anchor.isBefore(selection.focus);
  const start = forward ? anchorOffset : focusOffset;
  const end = forward ? focusOffset : anchorOffset;
  let result = "";
  let previousWasElement = true;
  for (const [index, node] of nodes.entries()) {
    if ($isElementNode(node) && !node.isInline()) {
      if (!previousWasElement) result += "\n";
      previousWasElement = !node.isEmpty();
      continue;
    }
    previousWasElement = false;
    let text = node.getTextContent();
    if ($isTextNode(node)) {
      let from = index === 0 ? start : 0;
      let to = index === nodes.length - 1 ? end : text.length;
      // 两个 element point 包住同一个文本节点时，offset 是子节点索引而不是字符。
      if (
        nodes.length === 1 &&
        selection.anchor.type === "element" &&
        selection.focus.type === "element" &&
        selection.anchor.offset !== selection.focus.offset
      ) {
        from = 0;
        to = text.length;
      }
      text = text.slice(from, to);
      if (text && $isPromptMentionNode(node)) text = node.getMarkdown();
    }
    result += text;
  }
  return result;
}

/** 剪切与复制都将相交 token 视为整体，但不能扩张仅触碰边界的选区。 */
export function $getAtomicPromptSelection(selection: RangeSelection): RangeSelection {
  const normalized = selection.clone();
  if (normalized.isCollapsed()) return normalized;
  const [start, end] = normalized.isBackward()
    ? [normalized.focus, normalized.anchor]
    : [normalized.anchor, normalized.focus];
  const startNode = start.getNode();
  const endNode = end.getNode();
  if (
    start.type === "text" &&
    $isPromptMentionNode(startNode) &&
    start.offset < startNode.getTextContentSize()
  ) {
    start.set(start.key, 0, "text");
  }
  if (end.type === "text" && $isPromptMentionNode(endNode) && end.offset > 0) {
    end.set(end.key, endNode.getTextContentSize(), "text");
  }
  return normalized;
}

const LINK_PATTERN = /\[(?:\\.|[^\\\]])*\]\((?:<(?:\\.|[^>])*?>|(?:\\.|[^)])*)\)/g;
const SKILL_DESTINATION_PATTERN = /\]\((?:<(.*)>|(.*))\)$/;

function $createMentionFromLink(markdown: string): LexicalNode | null {
  const part = parseMentionMarkdown(markdown)[0];
  if (part?.type === "skill") {
    const match = SKILL_DESTINATION_PATTERN.exec(markdown);
    return $createPromptMentionNode({
      id: `skill:${part.label}`,
      category: "skills",
      label: part.label,
      value: part.label,
      markdown,
      data: { path: match?.[1] ?? match?.[2] ?? "" },
    });
  }
  if (part?.type === "plugin" && part.pluginId) {
    return $createPromptMentionNode({
      id: `plugin:${part.pluginId}`,
      category: "plugins",
      label: part.label,
      value: part.pluginId,
      markdown,
      data: { pluginId: part.pluginId },
    });
  }
  return null;
}

/**
 * Fungu (docs/fungu/mention-skill-tampil-nama.md): link skill/plugin di teks yang masuk ke
 * composer (draf, riwayat, tempel) menjadi chip, bukan sintaks mentah. Markdown node sama persis
 * dengan sumbernya, jadi teks yang terkirim tidak berubah. Link lain tetap teks biasa.
 */
export function $createPromptNodesFromMarkdown(text: string): LexicalNode[] {
  const nodes: LexicalNode[] = [];
  // Fungu: baris baru jadi LineBreakNode seperti hasil ketik, agar blok kode bisa bergaya per baris.
  const pushText = (value: string) => {
    for (const [index, line] of value.split("\n").entries()) {
      if (index > 0) nodes.push($createLineBreakNode());
      if (line) nodes.push($createTextNode(line));
    }
  };
  let cursor = 0;
  for (const match of text.matchAll(LINK_PATTERN)) {
    if (isOffsetInPromptCode(text, match.index)) continue;
    const node = $createMentionFromLink(match[0]);
    if (!node) continue;
    pushText(text.slice(cursor, match.index));
    nodes.push(node);
    cursor = match.index + match[0].length;
  }
  pushText(text.slice(cursor));
  return nodes;
}
