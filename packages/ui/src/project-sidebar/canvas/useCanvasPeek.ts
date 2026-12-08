import { useCallback, useEffect, useMemo, useState } from "react";
import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import {
  canvasDraftGroupKey,
  CANVAS_UNASSIGNED_KEY,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  CANVAS_PEEK_INITIAL,
  CANVAS_PEEK_PAGE,
  projectCanvasPeekTree,
} from "@/project-sidebar/canvas/canvas-peek.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";

/**
 * Fungu: state tampilan mode "Lihat semua" di kanvas (docs/project-focus.md).
 *
 * Memisahkan state sementara (mode + batas muat per grup) dan proyeksi tree lengkap dari
 * CanvasView supaya file view tetap ramping. Tidak menulis preferensi sidebar atau kanvas.
 */
export function useCanvasPeek({
  fullTree,
  fullProjects,
  promptDrafts,
  focusedTaskKeys,
  focusedProjectKeys,
  isActiveTask,
  onSetTaskFocused,
  onSetProjectFocused,
}: {
  fullTree: ProjectTree;
  fullProjects: readonly VirtualProject[];
  promptDrafts: readonly PromptDraft[];
  focusedTaskKeys: readonly string[];
  focusedProjectKeys: readonly string[];
  isActiveTask(task: ProjectTask): boolean;
  onSetTaskFocused?: (task: ProjectTask, focused: boolean) => void;
  onSetProjectFocused?: (project: VirtualProject, focused: boolean) => void;
}) {
  const [peek, setPeek] = useState(false);
  const [peekLimits, setPeekLimits] = useState<Record<string, number>>({});
  const focusedTaskKeySet = useMemo(() => new Set(focusedTaskKeys), [focusedTaskKeys]);
  const focusedProjectKeySet = useMemo(() => new Set(focusedProjectKeys), [focusedProjectKeys]);

  const peekProjection = useMemo(
    () =>
      peek
        ? projectCanvasPeekTree(fullTree, peekLimits, {
            focusedTaskKeys: focusedTaskKeySet,
            isActiveTask,
          })
        : null,
    [peek, fullTree, peekLimits, focusedTaskKeySet, isActiveTask],
  );
  // Draf hanya diambil dari project yang difokuskan (plus "Tanpa project"), sama seperti
  // kanvas normal; mode Lihat semua tidak membuka draf project lain.
  const peekDrafts = useMemo(
    () =>
      promptDrafts.filter((draft) => {
        const key = canvasDraftGroupKey(draft);
        return key === CANVAS_UNASSIGNED_KEY || focusedProjectKeySet.has(key);
      }),
    [promptDrafts, focusedProjectKeySet],
  );

  // Mematikan mode mengosongkan batas muat supaya kunjungan berikutnya kembali ke 8 chat.
  const togglePeek = useCallback(() => {
    setPeek((current) => !current);
    setPeekLimits({});
  }, []);

  useEffect(() => {
    if (!peek) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea")) return;
      setPeek(false);
      setPeekLimits({});
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [peek]);

  const loadMore = useCallback((groupKey: string) => {
    setPeekLimits((current) => ({
      ...current,
      [groupKey]: (current[groupKey] ?? CANVAS_PEEK_INITIAL) + CANVAS_PEEK_PAGE,
    }));
  }, []);

  // Chat fokus di project tak-fokus tidak tampil setelah mode ditutup, jadi aksi Fokuskan
  // dari mode ini ikut memfokuskan project-nya.
  const focusTask = useCallback(
    (task: ProjectTask) => {
      onSetTaskFocused?.(task, true);
      if (task.projectId === null || !onSetProjectFocused) return;
      const project = fullProjects.find(
        (candidate) => candidate.id === task.projectId && candidate.hostId === task.hostId,
      );
      if (project) onSetProjectFocused(project, true);
    },
    [fullProjects, onSetProjectFocused, onSetTaskFocused],
  );
  const focusProject = useCallback(
    (project: VirtualProject | null) => {
      if (project && onSetProjectFocused) onSetProjectFocused(project, true);
    },
    [onSetProjectFocused],
  );

  return {
    peek,
    peekProjection,
    peekDrafts,
    focusedTaskKeySet,
    focusedProjectKeySet,
    togglePeek,
    loadMore,
    focusTask,
    focusProject,
  } as const;
}
