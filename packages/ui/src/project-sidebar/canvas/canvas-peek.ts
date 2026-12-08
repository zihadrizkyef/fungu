import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import { CANVAS_UNASSIGNED_KEY } from "@/project-sidebar/canvas/canvas-model.js";
import { compareProjectTaskRows, projectKey } from "@/project-sidebar/view.js";

/**
 * Fungu: mode "Lihat semua" di kanvas (docs/project-focus.md § Mode "Lihat semua" di kanvas).
 *
 * Tiap project dibatasi agar kanvas tidak merender seluruh isi project pada frame pertama.
 * Chat yang sudah difokuskan dan chat yang sedang dibuka selalu ikut; sisanya diambil sesuai
 * batas per project. Sisa yang tidak tampil dihitung per grup agar model kanvas bisa
 * menaruh baris "Muat lagi" dan header menampilkan `tampil / total`.
 */
export const CANVAS_PEEK_INITIAL = 8;
export const CANVAS_PEEK_PAGE = 20;

export function canvasPeekGroupKey(task: Pick<ProjectTask, "hostId" | "projectId">): string {
  return task.projectId === null
    ? CANVAS_UNASSIGNED_KEY
    : projectKey({ id: task.projectId, hostId: task.hostId });
}

export interface CanvasPeekProjection {
  tree: ProjectTree;
  hiddenByGroup: ReadonlyMap<string, number>;
}

export function projectCanvasPeekTree(
  tree: ProjectTree,
  limits: Readonly<Record<string, number>>,
  options: {
    focusedTaskKeys: ReadonlySet<string>;
    isActiveTask(task: ProjectTask): boolean;
  },
): CanvasPeekProjection {
  const groups = new Map<string, ProjectTask[]>();
  for (const task of tree.tasks) {
    if (task.archived) continue;
    const key = canvasPeekGroupKey(task);
    const current = groups.get(key);
    if (current) current.push(task);
    else groups.set(key, [task]);
  }

  const included: ProjectTask[] = [];
  const hiddenByGroup = new Map<string, number>();
  for (const [key, tasks] of groups) {
    tasks.sort((left, right) => compareProjectTaskRows(left, right, "project"));
    // Batas dihitung dari chat yang belum difokuskan; chat fokus/aktif tidak boleh
    // menghabiskan kuota sehingga node yang sudah ada malah tersembunyi.
    const limit = Math.max(0, limits[key] ?? CANVAS_PEEK_INITIAL);
    let shownUnfocused = 0;
    let includedCount = 0;
    for (const task of tasks) {
      const pinned = options.focusedTaskKeys.has(taskFocusKey(task)) || options.isActiveTask(task);
      if (pinned || shownUnfocused < limit) {
        included.push(task);
        includedCount += 1;
        if (!pinned) shownUnfocused += 1;
      }
    }
    const hidden = tasks.length - includedCount;
    if (hidden > 0) hiddenByGroup.set(key, hidden);
  }

  return {
    tree: included.length === tree.tasks.length ? tree : { ...tree, tasks: included },
    hiddenByGroup,
  };
}
