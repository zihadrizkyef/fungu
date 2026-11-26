import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";

/** Fungu: tanda fokus hanya mengubah tampilan sidebar; lihat docs/project-focus.md. */
export interface ProjectFocusState {
  focusMode: boolean;
  focusedProjects: readonly string[];
  focusedTasks: readonly string[];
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

/**
 * Menyaring tree untuk render sidebar saja. Navigasi, composer, dan status belum dibaca
 * tetap memakai tree asli. Sesi yang sedang dibuka (`activeTask`, kunci workspace + taskId)
 * selalu tampil supaya chat baru tidak hilang dari sidebar.
 */
export function applyProjectFocus(
  tree: ProjectTree,
  focus: ProjectFocusState,
  activeTask: { workspaceKey: string; taskId: string } | null,
): ProjectTree {
  if (!focus.focusMode) return tree;
  const focusedProjects = new Set(focus.focusedProjects);
  const existingFocused = tree.projects.filter((project) =>
    focusedProjects.has(projectKey(project)),
  );
  const projectFilterActive = existingFocused.length > 0;
  const projectVisible = (key: string | null) =>
    !projectFilterActive || (key !== null && focusedProjects.has(key));
  const taskProjectKey = (task: ProjectTask) =>
    task.projectId === null ? null : projectKey({ id: task.projectId, hostId: task.hostId });

  const focusedTasks = new Set(focus.focusedTasks);
  // Project yang punya minimal satu sesi bertanda (sesi yang masih ada saja yang dihitung).
  const projectsWithFocusedTasks = new Set<string>();
  for (const task of tree.tasks) {
    if (focusedTasks.has(taskFocusKey(task)))
      projectsWithFocusedTasks.add(taskProjectKey(task) ?? "unassigned");
  }
  const tasks = tree.tasks.filter((task) => {
    const key = taskFocusKey(task);
    if (
      activeTask &&
      task.taskId === activeTask.taskId &&
      (task.workspaceIdentity?.trim() || task.workspacePath) === activeTask.workspaceKey
    )
      return true;
    const owner = taskProjectKey(task);
    if (!projectVisible(owner)) return false;
    return !projectsWithFocusedTasks.has(owner ?? "unassigned") || focusedTasks.has(key);
  });
  const projects = projectFilterActive ? existingFocused : tree.projects;
  if (projects === tree.projects && tasks.length === tree.tasks.length) return tree;
  return { ...tree, projects, tasks };
}
