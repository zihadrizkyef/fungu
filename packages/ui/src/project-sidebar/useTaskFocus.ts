import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { isActiveTask, taskFocusKey, type ActiveTaskRef } from "@/project-sidebar/focus.js";

/**
 * Fungu (docs/project-focus.md): chat baru yang user buka otomatis masuk fokus, dan chat
 * yang baru saja diselesaikan tidak ditampilkan lagi walau masih dibuka.
 *
 * Chat "baru" = muncul di tree setelah pemuatan pertama jendela ini. Chat lama yang dibuka
 * (misalnya dari pencarian) tidak dimasukkan; ia hanya tampil selama dibuka.
 */
export function useTaskFocus(
  tree: ProjectTree,
  loading: boolean,
  active: ActiveTaskRef | null,
  focusedTasks: readonly string[],
  setTaskFocused: (task: ProjectTask, focused: boolean) => void,
  /** Fungu: chat baru buatan user, sebelum masuk fokus (docs/fungu/pohon-kanvas.md). */
  onFreshTask?: (task: ProjectTask) => void,
) {
  const known = useRef<Set<string> | null>(null);
  const fresh = useRef(new Set<string>());
  // Fungu: chat yang diarsip otomatis keluar dari fokus. Arsip hanya bisa dilakukan user, dan
  // chat arsip tidak bisa diuncentang di dialog Fokus, jadi tanpa ini ia menahan project-nya
  // di sidebar. Pemeriksaan ini juga membersihkan entri lama yang sudah tersimpan.
  useEffect(() => {
    if (loading) return;
    const focused = new Set(focusedTasks);
    for (const task of tree.tasks) {
      if (task.archived && focused.has(taskFocusKey(task))) setTaskFocused(task, false);
    }
  }, [tree, loading, focusedTasks, setTaskFocused]);
  useEffect(() => {
    if (loading) return;
    if (!known.current) {
      known.current = new Set(tree.tasks.map(taskFocusKey));
      return;
    }
    for (const task of tree.tasks) {
      const key = taskFocusKey(task);
      if (known.current.has(key)) continue;
      known.current.add(key);
      fresh.current.add(key);
    }
    // Bug 原因：worktree 会话由 Host 异步创建，结束后才由 shell 打开；用户在创建期间
    // 新建草稿会清空 draftWorktreeCreationId，shell 结束时的交接随之中止，会话不会成为
    // active，于是“新会话且正在打开”这一条自动聚焦条件永远不成立，chat 从聚焦侧栏消失。
    // 修复依据：worktree 任务只由用户操作产生（新建任务勾选 worktree / Fork 到 worktree），
    // worktreeRoot 是任务行的稳定标记（docs/git/worktree.md §6.6.1），所以新出现的 worktree
    // 任务直接视为用户开始的新 chat 加入聚焦，不依赖它是否被打开。
    for (const created of tree.tasks) {
      const key = taskFocusKey(created);
      if (!fresh.current.has(key)) continue;
      if (!isActiveTask(created, active) && !created.worktreeRoot) continue;
      fresh.current.delete(key);
      onFreshTask?.(created);
      setTaskFocused(created, true);
    }
  }, [tree, loading, active, onFreshTask, setTaskFocused]);

  // Chat yang diselesaikan saat sedang dibuka harus langsung hilang; pengecualian
  // "sedang dibuka" berlaku lagi hanya setelah user pindah lalu membukanya kembali.
  const activeKey = active ? `${active.workspaceKey}\n${active.taskId}` : null;
  const [suppressed, setSuppressed] = useState<string | null>(null);
  useEffect(() => {
    if (suppressed && suppressed !== activeKey) setSuppressed(null);
  }, [activeKey, suppressed]);
  const setTaskFocusedByUser = useCallback(
    (task: ProjectTask, focused: boolean) => {
      if (!focused && active && isActiveTask(task, active)) setSuppressed(activeKey);
      setTaskFocused(task, focused);
    },
    [active, activeKey, setTaskFocused],
  );
  const visibleActive = useMemo(
    () => (active && suppressed !== activeKey ? active : null),
    [active, activeKey, suppressed],
  );
  return { visibleActive, setTaskFocusedByUser };
}
