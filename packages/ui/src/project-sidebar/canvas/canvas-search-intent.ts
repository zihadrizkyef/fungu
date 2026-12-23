/**
 * Fungu: jembatan permintaan dari palet Ctrl+K ke sidebar project (docs/fungu/cari-langsung-kanvas.md).
 *
 * Palet tidak pernah menulis preferensi fokus sendiri. Ia hanya menaruh satu permintaan tertunda
 * di store ini; ProjectSidebar (`useCanvasSearchIntent`) adalah satu-satunya pemilik yang
 * menerapkannya lewat `preferences.setProjectFocused` / `setTaskFocusedByUser` dan `createTaskInProject`.
 * Satu slot saja: permintaan baru menggantikan yang belum diterapkan (last-wins).
 */
import { useEffect } from "react";
import { create } from "zustand";
import { logger } from "@/logger.js";
import { projectKey } from "@/project-sidebar/view.js";
import { useCanvasTreeStore } from "@/project-sidebar/canvas/canvas-tree-store.js";
import type {
  ProjectTask,
  ProjectTree,
  VirtualProject,
} from "@/project-sidebar/contract.js";

export type CanvasSearchIntent =
  | { kind: "show-project"; hostId: string; projectId: string }
  | { kind: "new-chat"; hostId: string; projectId: string }
  | { kind: "pin-task"; workspaceKey: string; taskId: string };

interface CanvasSearchIntentState {
  pending: CanvasSearchIntent | null;
  /** Menyimpan permintaan baru; objek baru selalu dibuat supaya konsumen bereaksi walau isinya sama. */
  request: (intent: CanvasSearchIntent) => void;
  /** Mengembalikan permintaan tertunda lalu mengosongkannya; null bila tidak ada. */
  consume: () => CanvasSearchIntent | null;
  /** Membuang permintaan tertunda tanpa menerapkannya (mis. project tidak dikenal). */
  clear: () => void;
}

export const useCanvasSearchIntentStore = create<CanvasSearchIntentState>((set, get) => ({
  pending: null,
  request: (intent) => set({ pending: { ...intent } }),
  consume: () => {
    const current = get().pending;
    if (current) set({ pending: null });
    return current;
  },
  clear: () => {
    if (get().pending) set({ pending: null });
  },
}));

/** Minta sidebar memfokuskan project (masuk daftar fokus, project tidak berubah lainnya). */
export function requestCanvasShowProject(hostId: string, projectId: string): void {
  useCanvasSearchIntentStore.getState().request({ kind: "show-project", hostId, projectId });
}

/** Minta sidebar memfokuskan project lalu membuat chat baru di dalamnya. */
export function requestCanvasNewChat(hostId: string, projectId: string): void {
  useCanvasSearchIntentStore.getState().request({ kind: "new-chat", hostId, projectId });
}

/** Minta sidebar memfokuskan satu chat (dan project-nya, karena chat fokus tidak menarik project). */
export function requestCanvasPinTask(workspaceKey: string, taskId: string): void {
  useCanvasSearchIntentStore.getState().request({ kind: "pin-task", workspaceKey, taskId });
}

/** Kunci workspace sama dengan `workspaceIdentity?.trim() || workspacePath` (AGENTS.md, Workspace Identity). */
function taskWorkspaceKey(task: Pick<ProjectTask, "workspaceIdentity" | "workspacePath">): string {
  return task.workspaceIdentity?.trim() || task.workspacePath;
}

function findProject(
  tree: ProjectTree,
  hostId: string,
  projectId: string,
): VirtualProject | undefined {
  return tree.projects.find((project) => project.id === projectId && project.hostId === hostId);
}

interface CanvasSearchIntentOptions {
  tree: ProjectTree;
  loading: boolean;
  setProjectFocused: (project: VirtualProject, focused: boolean) => void;
  setTaskFocused: (task: ProjectTask, focused: boolean) => void;
  createTaskInProject: (project: VirtualProject | null) => void;
}

/**
 * Menerapkan permintaan palet dari sidebar. Dipanggil sekali di ProjectSidebar. Permintaan
 * ditahan selama tree belum termuat; pin-task juga ditahan bila chat-nya belum ada di tree dan
 * dicoba lagi setiap tree berubah. Tidak memakai timer.
 */
export function useCanvasSearchIntent({
  tree,
  loading,
  setProjectFocused,
  setTaskFocused,
  createTaskInProject,
}: CanvasSearchIntentOptions): void {
  const pending = useCanvasSearchIntentStore((state) => state.pending);

  useEffect(() => {
    if (!pending || loading) return;

    if (pending.kind === "pin-task") {
      const task = tree.tasks.find(
        (item) =>
          item.taskId === pending.taskId && taskWorkspaceKey(item) === pending.workspaceKey,
      );
      // Chat belum ada di tree (mis. belum termuat): permintaan tetap tertunda sampai tree berubah.
      if (!task) return;
      useCanvasSearchIntentStore.getState().consume();
      // Chat fokus tidak menarik project-nya (docs/project-focus.md, aturan 2), jadi project
      // dipastikan ikut tampil lebih dulu.
      if (task.projectId !== null) {
        const project = findProject(tree, task.hostId, task.projectId);
        if (project) setProjectFocused(project, true);
      }
      setTaskFocused(task, true);
      return;
    }

    const project = findProject(tree, pending.hostId, pending.projectId);
    useCanvasSearchIntentStore.getState().consume();
    if (!project) {
      logger.warn("[canvas-search-intent] project dari palet tidak ditemukan", {
        kind: pending.kind,
        hostId: pending.hostId,
        projectId: pending.projectId,
      });
      return;
    }
    setProjectFocused(project, true);
    if (pending.kind === "new-chat") createTaskInProject(project);
    // Fungu: project bisa berada di luar cabang aktif (docs/fungu/pohon-kanvas.md §Aturan cabang, 6).
    else useCanvasTreeStore.getState().requestReveal(projectKey(project));
  }, [createTaskInProject, loading, pending, setProjectFocused, setTaskFocused, tree]);
}
