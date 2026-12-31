/**
 * Fungu: chat dan project baru masuk ke cabang yang sedang dibuka (docs/fungu/pohon-kanvas.md
 * §Aturan cabang, 4). Dipanggil ProjectSidebar karena di sanalah chat/project baru dikenali.
 */
import { useCallback, useEffect, useRef } from "react";
import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { taskFocusKey, taskProjectKey } from "@/project-sidebar/focus.js";
import { projectKey } from "@/project-sidebar/view.js";
import {
  canvasBranchKeys,
  isCombinedCanvasBranch,
  toCanvasBranch,
} from "@/project-sidebar/canvas/canvas-combined.js";
import {
  canvasGroupKey,
  selectCanvasParents,
  useCanvasTreeStore,
} from "@/project-sidebar/canvas/canvas-tree-store.js";
import {
  onPromptDraftCreated,
  usePromptDraftStore,
  wasPromptDraftSession,
} from "@/store/promptDraftStore.js";

/** Apakah `key` atau salah satu leluhur tersimpannya adalah `ancestor`. */
function isPlacedUnder(
  parents: Readonly<Record<string, string | null>>,
  key: string | null,
  ancestor: string,
): boolean {
  const seen = new Set<string>();
  let current = key;
  while (current !== null && !seen.has(current)) {
    if (current === ancestor) return true;
    seen.add(current);
    current = parents[current] ?? null;
  }
  return false;
}

export function useCanvasBranchAdoption({
  scope,
  tree,
  loading,
  focusedProjects,
}: {
  scope: string;
  tree: ProjectTree;
  loading: boolean;
  focusedProjects: readonly string[];
}): (task: ProjectTask) => void {
  const focusedRef = useRef(focusedProjects);
  focusedRef.current = focusedProjects;

  const adopt = useCallback(
    (key: string, defaultParent: string | null, requested: string | null) => {
      const store = useCanvasTreeStore.getState();
      const parents = selectCanvasParents(store, scope);
      if (parents[key] !== undefined) return;
      const target = requested ?? store.branches[scope] ?? null;
      if (target === null) return;
      // Cabang tersimpan bisa sedang tidak tampil (project lepas fokus); jangan taruh node di sana.
      const isShown = (holder: string) =>
        focusedRef.current.includes(holder) ||
        store.groups.some((group) => canvasGroupKey(group.id) === holder);
      if (isCombinedCanvasBranch(target)) {
        // Tampilan gabungan bukan induk: yang baru ditambahkan ke tampilan, induknya tetap bawaan.
        const keys = canvasBranchKeys(target);
        if (!keys.some(isShown)) return;
        if (keys.some((holder) => isPlacedUnder(parents, defaultParent, holder))) return;
        store.setBranch(scope, toCanvasBranch([...keys, key]));
        return;
      }
      if (!isShown(target)) return;
      // Sudah berada di cabang lewat project-nya: biarkan di tempat bawaannya.
      if (requested === null && isPlacedUnder(parents, defaultParent, target)) return;
      store.setParent(scope, key, target);
    },
    [scope],
  );

  const knownProjects = useRef<Set<string> | null>(null);
  const previousFocused = useRef(new Set(focusedProjects));
  useEffect(() => {
    if (loading) return;
    const keys = tree.projects.map(projectKey);
    const known = knownProjects.current;
    const before = previousFocused.current;
    const focused = new Set(focusedProjects);
    if (known === null) {
      knownProjects.current = new Set(keys);
      previousFocused.current = focused;
      return;
    }
    for (const key of keys) {
      if (known.has(key) || !focused.has(key)) continue;
      known.add(key);
      // Project remote yang baru terhubung juga "baru" di tree, tetapi sudah difokuskan sejak dulu.
      // Jendela lain menerima fokus lewat event storage; hanya jendela yang dipakai user menempatkan.
      if (!before.has(key) && document.hasFocus()) adopt(key, null, null);
    }
    previousFocused.current = focused;
  }, [adopt, focusedProjects, loading, tree.projects]);

  // "Chat baru di sini" dan cabang yang dibuka berlaku saat drafnya muncul; chat mewarisinya.
  useEffect(
    () =>
      onPromptDraftCreated((draft) => {
        const owner =
          draft.projectId === null
            ? null
            : projectKey({ id: draft.projectId, hostId: draft.hostId });
        const pending = useCanvasTreeStore.getState().takePendingChat();
        const requested = pending && pending.projectKey === owner ? pending.parent : null;
        adopt(`draft:${draft.id}`, owner, requested);
      }),
    [adopt],
  );

  return useCallback(
    (task: ProjectTask) => {
      // Chat yang lahir dari draf mewarisi tempat drafnya. Task bisa tiba sebelum draf sempat
      // ditautkan, jadi draf yang sedang dikirim di project yang sama juga dihitung.
      const { drafts, sendingIds } = usePromptDraftStore.getState();
      const fromDraft =
        wasPromptDraftSession(task.taskId) ||
        drafts.some(
          (draft) =>
            draft.sessionId === task.taskId ||
            (!task.createdByAgent &&
              sendingIds[draft.id] &&
              draft.projectId === task.projectId &&
              draft.hostId === task.hostId),
        );
      if (fromDraft) return;
      const owner = taskProjectKey(task);
      // Chat buatan agent tidak boleh memakai permintaan "Chat baru di sini" milik user.
      const pending = task.createdByAgent ? null : useCanvasTreeStore.getState().takePendingChat();
      // Draf chat bisa ditinggalkan lalu user membuat chat lain; project yang berbeda berarti
      // permintaan "Chat baru di sini" itu bukan untuk chat ini.
      const requested = pending && pending.projectKey === owner ? pending.parent : null;
      adopt(taskFocusKey(task), owner, requested);
    },
    [adopt],
  );
}
