import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";

/** Fungu: fokus project dan chat selesai hanya mengubah tampilan sidebar; lihat docs/project-focus.md. */
export interface ProjectFocusState {
  /** Sakelar "Tampilkan yang disembunyikan": true = tidak ada yang disaring. */
  showHidden: boolean;
  focusedProjects: readonly string[];
  doneTasks: readonly string[];
}

export function taskFocusKey(
  task: Pick<ProjectTask, "hostId" | "workspacePath" | "workspaceIdentity" | "taskId">,
): string {
  return JSON.stringify([
    task.hostId,
    task.workspaceIdentity?.trim() || task.workspacePath,
    task.taskId,
  ]);
}

/** Ada sesuatu yang sedang disembunyikan dari tree ini (untuk label "Fokus" di header). */
export function hasProjectFocusFilter(tree: ProjectTree, focus: ProjectFocusState): boolean {
  return !focus.showHidden && applyProjectFocus(tree, focus, null) !== tree;
}

/**
 * Menyaring tree untuk render sidebar saja. Navigasi, composer, dan pencarian tetap memakai
 * tree asli. Chat bertanda selesai selalu disembunyikan (keputusan user). Bila ada project
 * bertanda fokus, hanya project itu dan chat-nya yang tampil; chat yang sedang dibuka
 * (`activeTask`) dikecualikan dari aturan project supaya chat baru tidak hilang.
 */
export function applyProjectFocus(
  tree: ProjectTree,
  focus: ProjectFocusState,
  activeTask: { workspaceKey: string; taskId: string } | null,
): ProjectTree {
  if (focus.showHidden) return tree;
  const focusedProjects = new Set(focus.focusedProjects);
  const existingFocused = tree.projects.filter((project) =>
    focusedProjects.has(projectKey(project)),
  );
  const projectFilterActive = existingFocused.length > 0;
  const doneTasks = new Set(focus.doneTasks);
  const tasks = tree.tasks.filter((task) => {
    if (doneTasks.has(taskFocusKey(task))) return false;
    if (!projectFilterActive) return true;
    if (
      activeTask &&
      task.taskId === activeTask.taskId &&
      (task.workspaceIdentity?.trim() || task.workspacePath) === activeTask.workspaceKey
    )
      return true;
    return (
      task.projectId !== null &&
      focusedProjects.has(projectKey({ id: task.projectId, hostId: task.hostId }))
    );
  });
  const projects = projectFilterActive ? existingFocused : tree.projects;
  if (projects === tree.projects && tasks.length === tree.tasks.length) return tree;
  return { ...tree, projects, tasks };
}
