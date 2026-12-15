import { useCallback } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ChatComposerAttachment } from "@/lib/chatAttachments.js";
import { composerAttachmentsFromDraft } from "@/lib/promptDraftAttachments.js";
import { usePromptDraftStore, type PromptDraft } from "@/store/promptDraftStore.js";

/**
 * Fungu: 新建 chat 入口（index.tsx 的 start），草稿与普通新建共用同一条路径，只多带 initialPrompt
 * 和草稿附件；附件由 Root 在内存中交给新 composer，不进入 localStorage 之外的任何通道。
 */
export type StartDraftChat = (
  projectId: string | undefined,
  hostId: string | undefined,
  taskGroupId: undefined,
  initialPrompt: string,
  initialAttachments?: readonly ChatComposerAttachment[],
) => unknown;

/**
 * Fungu: 草稿的唯一动作入口（docs/fungu/draft-prompt.md §3–4）。侧栏与画布都调用这里，
 * 不各自实现 onCreateTask 或撤销 toast。返回的回调引用稳定，可直接放进 context。
 */
export function usePromptDraftActions(startChat: StartDraftChat) {
  const { intl } = useZCodeIntl();
  const removeDraft = usePromptDraftStore((state) => state.removeDraft);
  const restoreDraft = usePromptDraftStore((state) => state.restoreDraft);

  // 每次操作单独一条 toast（不用 dedupeKey），否则连续删除两个草稿时第一个的撤销会被覆盖。
  const showUndoToast = useCallback(
    (message: string, draft: PromptDraft) => {
      toast(message, {
        position: "bottom-center",
        variant: "info",
        dismissible: true,
        dismissLabel: intl.formatMessage({ id: "projectManagement.dismiss" }),
        actionLabel: intl.formatMessage({ id: "promptDraft.undo" }),
        onAction: () => restoreDraft(draft),
      });
    },
    [intl, restoreDraft],
  );

  // docs/fungu/draft-prompt.md §3：Jalankan mengisi composer chat baru lalu draf langsung dihapus
  // dari kanvas (tanpa toast Urungkan, tanpa penanda "dipakai"). Teks dan lampiran sudah pindah ke
  // composer, jadi tidak ada yang hilang.
  const runDraft = useCallback(
    (draft: PromptDraft) => {
      const attachments = draft.attachments?.length
        ? composerAttachmentsFromDraft(draft.attachments)
        : undefined;
      startChat(draft.projectId ?? undefined, draft.hostId, undefined, draft.text, attachments);
      removeDraft(draft.id);
    },
    [removeDraft, startChat],
  );

  const deleteDraft = useCallback(
    (draft: PromptDraft) => {
      const removed = removeDraft(draft.id);
      if (removed) showUndoToast(intl.formatMessage({ id: "promptDraft.deleted" }), removed);
    },
    [intl, removeDraft, showUndoToast],
  );

  return { runDraft, deleteDraft };
}
