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
  setTaskFocused: (task: ProjectTask, focused: boolean) => void,
) {
  const known = useRef<Set<string> | null>(null);
  const fresh = useRef(new Set<string>());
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
    const created = tree.tasks.find(
      (task) => fresh.current.has(taskFocusKey(task)) && isActiveTask(task, active),
    );
    if (created) {
      fresh.current.delete(taskFocusKey(created));
      setTaskFocused(created, true);
    }
  }, [tree, loading, active, setTaskFocused]);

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
