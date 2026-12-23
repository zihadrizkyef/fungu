import { useEffect } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $getSelection,
  $isRangeSelection,
  $setSelection,
  COMMAND_PRIORITY_HIGH,
  COPY_COMMAND,
  CUT_COMMAND,
  PASTE_COMMAND,
  type LexicalEditor,
} from "lexical";
import {
  $createPromptNodesFromMarkdown,
  $getAtomicPromptSelection,
  $getPromptSelectionMarkdown,
} from "@/mentions/promptSerialization.js";
import { toCompactMentionText } from "@/mentions/mentionMarkdown.js";

// Fungu: text/plain berisi bentuk ringkas; markdown penuh ikut di tipe ini supaya tempel ke
// composer tetap membawa path skill (docs/fungu/mention-skill-tampil-nama.md).
export const PROMPT_MARKDOWN_CLIPBOARD_TYPE = "application/x-fungu-prompt-markdown";

export function registerPromptClipboard(editor: LexicalEditor): () => void {
  const handle = (event: ClipboardEvent | KeyboardEvent | null, cut: boolean): boolean => {
    const selection = $getSelection();
    if (
      !$isRangeSelection(selection) ||
      selection.isCollapsed() ||
      !event ||
      !("clipboardData" in event) ||
      !event.clipboardData
    )
      return false;
    const atomic = $getAtomicPromptSelection(selection);
    try {
      const markdown = $getPromptSelectionMarkdown(atomic);
      event.clipboardData.setData("text/plain", toCompactMentionText(markdown));
      event.clipboardData.setData(PROMPT_MARKDOWN_CLIPBOARD_TYPE, markdown);
    } catch {
      // 根因：返回 false 会继续进入 PlainTextPlugin 的默认 CUT，写入失败仍可能删除选区。
      // 消费失败事件，保留草稿，让用户可以再次复制/剪切。
      event.preventDefault();
      return true;
    }
    event.preventDefault();
    if (cut && editor.isEditable()) {
      $setSelection(atomic);
      atomic.removeText();
    }
    return true;
  };
  const unregisterCopy = editor.registerCommand(
    COPY_COMMAND,
    (event) => handle(event, false),
    COMMAND_PRIORITY_HIGH,
  );
  const unregisterCut = editor.registerCommand(
    CUT_COMMAND,
    (event) => handle(event, true),
    COMMAND_PRIORITY_HIGH,
  );
  const unregisterPaste = editor.registerCommand(
    PASTE_COMMAND,
    (event) => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || !editor.isEditable()) return false;
      const data = "clipboardData" in event ? event.clipboardData : null;
      const markdown = data?.getData(PROMPT_MARKDOWN_CLIPBOARD_TYPE);
      if (!markdown) return false;
      event.preventDefault();
      selection.insertNodes($createPromptNodesFromMarkdown(markdown));
      return true;
    },
    COMMAND_PRIORITY_HIGH,
  );
  return () => {
    unregisterPaste();
    unregisterCopy();
    unregisterCut();
  };
}

export function PromptClipboardPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => registerPromptClipboard(editor), [editor]);
  return null;
}
