import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  announceCanvasDraftHeirs,
  inheritCanvasKeys,
  inheritCanvasTreePlaces,
} from "@/project-sidebar/canvas/canvas-draft-link.js";
import {
  listCanvasStateScopes,
  readCanvasState,
  writeCanvasState,
} from "@/project-sidebar/canvas/canvas-storage.js";
import type { ProjectSidebarProps, ProjectTask } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import {
  draftProjectKey,
  isPromptDraftLocked,
  usePromptDraftList,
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
export function usePromptDraftActions(
  startChat: StartDraftChat,
  openSession: ProjectSidebarProps["onSelectTask"],
) {
  const { intl } = useZCodeIntl();
  const removeDraft = usePromptDraftStore((state) => state.removeDraft);
  const restoreDraft = usePromptDraftStore((state) => state.restoreDraft);
  // Jalur pilih chat berganti identitas saat tree berubah; callback di bawah harus tetap stabil.
  const openSessionRef = useRef(openSession);
  openSessionRef.current = openSession;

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
    ({ id }: PromptDraft) => {
      // Daftar di kanvas/sidebar bisa membawa isi lama; yang berlaku ada di store.
      const draft = usePromptDraftStore.getState().drafts.find((item) => item.id === id);
      if (!draft) return;
      if (!isPromptDraftLocked(draft)) {
        startChat(draft.projectId ?? undefined, draft.hostId, undefined, draft.id);
      } else if (draft.sessionId) {
        void openSessionRef.current(draft.workspacePath, draft.sessionId, draft.workspaceIdentity);
      }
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
 * Draf yang sudah terkirim di-settle saat chat-nya muncul di tree (tree penuh, bukan yang
 * difokuskan), termasuk setelah reload. Chat difokuskan lebih dulu; draf baru dihapus setelah itu,
 * supaya tidak ada render yang tidak menampilkan keduanya.
 */
export function useSettleSentPromptDrafts({
  tasks,
  loading,
  focusedTasks,
  setTaskFocused,
}: {
  tasks: readonly ProjectTask[];
  loading: boolean;
  focusedTasks: ReadonlySet<string>;
  setTaskFocused: (task: ProjectTask, focused: boolean) => void;
}) {
  const drafts = usePromptDraftList();
  useEffect(() => {
    if (loading) return;
    for (const draft of drafts) {
      if (!draft.sessionId) continue;
      const task = tasks.find((item) => item.taskId === draft.sessionId);
      if (!task) continue;
      const taskKey = taskFocusKey(task);
      // Chat arsip otomatis dilepas dari fokus, jadi tidak ditunggu.
      if (!task.archived && !focusedTasks.has(taskKey)) {
        setTaskFocused(task, true);
        continue;
      }
      const heirs = [[`draft:${draft.id}`, taskKey] as const];
      inheritCanvasTreePlaces(heirs);
      for (const scope of listCanvasStateScopes()) {
        const state = readCanvasState(scope);
        writeCanvasState(scope, {
          ...state,
          positions: inheritCanvasKeys(state.positions, heirs),
          sizes: inheritCanvasKeys(state.sizes, heirs),
        });
      }
      announceCanvasDraftHeirs(heirs);
      usePromptDraftStore.getState().settleDraft(draft.id);
    }
  }, [drafts, tasks, loading, focusedTasks, setTaskFocused]);
}

/** Draf per project untuk baris sidebar; Map hanya berganti bila daftar drafnya berubah. */
export function usePromptDraftsByProject(
  drafts: readonly PromptDraft[],
  tasks: readonly ProjectTask[],
): ReadonlyMap<string, PromptDraft[]> {
  // Baris draf disembunyikan begitu baris chat-nya ada, sambil menunggu settle. Diringkas jadi
  // string supaya perubahan tree biasa tidak membuat presentasi baris baru.
  const sentDraftIds = drafts
    .filter(
      (draft) => draft.sessionId && tasks.some((task) => task.taskId === draft.sessionId),
    )
    .map((draft) => draft.id)
    .join();
  return useMemo(() => {
    const byProject = new Map<string, PromptDraft[]>();
    const sent = new Set(sentDraftIds.split(","));
    for (const draft of drafts) {
      if (!draft.projectId || sent.has(draft.id)) continue;
      const key = draftProjectKey(draft);
      byProject.set(key, [...(byProject.get(key) ?? []), draft]);
    }
    return byProject;
  }, [drafts, sentDraftIds]);
}
