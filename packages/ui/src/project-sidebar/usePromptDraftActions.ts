import { useCallback, useEffect } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  isPromptDraftLocked,
  usePromptDraftStore,
  type PromptDraft,
} from "@/store/promptDraftStore.js";
import { flushV4ComposerDrafts } from "@/v4/composer/composerDraftWorkspaceTransfer.js";

/** Fungu: 新建 chat 入口（index.tsx 的 start）；带 promptDraftId 即打开已有草稿。 */
export type StartDraftChat = (
  projectId: string | undefined,
  hostId: string | undefined,
  taskGroupId: undefined,
  promptDraftId: string,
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

  // Draf tidak dihapus saat dibuka; composer chat baru menjadi draf itu.
  const openDraft = useCallback(
    (draft: PromptDraft) => {
      if (isPromptDraftLocked(draft)) return;
      startChat(draft.projectId ?? undefined, draft.hostId, undefined, draft.id);
    },
    [startChat],
  );

  const deleteDraft = useCallback(
    (draft: PromptDraft) => {
      // Flush dulu supaya Urungkan mengembalikan isi terakhir; composer yang membukanya ikut kosong.
      flushV4ComposerDrafts();
      const removed = removeDraft(draft.id);
      if (removed) showUndoToast(intl.formatMessage({ id: "promptDraft.deleted" }), removed);
    },
    [intl, removeDraft, showUndoToast],
  );

  return { openDraft, deleteDraft };
}

/**
 * Draf yang sudah terkirim dihapus saat chat-nya muncul di tree (tree penuh, bukan yang difokuskan),
 * termasuk setelah reload. Pewarisan posisi kanvas menempel di titik ini.
 */
export function useSettleSentPromptDrafts(tasks: readonly { taskId: string }[]) {
  const drafts = usePromptDraftStore((state) => state.drafts);
  const settleDraft = usePromptDraftStore((state) => state.settleDraft);
  useEffect(() => {
    for (const draft of drafts) {
      if (draft.sessionId && tasks.some((task) => task.taskId === draft.sessionId))
        settleDraft(draft.id);
    }
  }, [drafts, tasks, settleDraft]);
}
