import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";

/** Fungu: sidebar hanya menampilkan daftar fokus; lihat docs/project-focus.md. */
export interface ProjectFocusState {
  focusedProjects: readonly string[];
  focusedTasks: readonly string[];
}

export type ActiveTaskRef = { workspaceKey: string; taskId: string };

export function taskFocusKey(
  task: Pick<ProjectTask, "hostId" | "workspacePath" | "workspaceIdentity" | "taskId">,
): string {
  return JSON.stringify([
    task.hostId,
    task.workspaceIdentity?.trim() || task.workspacePath,
    task.taskId,
  ]);
}

export function isActiveTask(task: ProjectTask, activeTask: ActiveTaskRef | null): boolean {
  return Boolean(
    activeTask &&
    task.taskId === activeTask.taskId &&
    (task.workspaceIdentity?.trim() || task.workspacePath) === activeTask.workspaceKey,
  );
}

/**
 * Menyaring tree untuk render sidebar saja. Dialog Fokus, navigasi, composer, dan pencarian
 * tetap memakai tree asli. Chat tampil bila difokuskan atau sedang dibuka (`activeTask`);
 * project tampil bila difokuskan atau memiliki chat yang tampil.
 */
export function applyProjectFocus(
  tree: ProjectTree,
  focus: ProjectFocusState,
  activeTask: ActiveTaskRef | null,
): ProjectTree {
  const focusedProjects = new Set(focus.focusedProjects);
  const focusedTasks = new Set(focus.focusedTasks);
  const tasks = tree.tasks.filter(
    (task) => focusedTasks.has(taskFocusKey(task)) || isActiveTask(task, activeTask),
  );
  const owners = new Set(
    tasks.flatMap((task) =>
      task.projectId === null ? [] : [projectKey({ id: task.projectId, hostId: task.hostId })],
    ),
  );
  const projects = tree.projects.filter((project) => {
    const key = projectKey(project);
    return focusedProjects.has(key) || owners.has(key);
  });
  if (projects.length === tree.projects.length && tasks.length === tree.tasks.length) return tree;
  return { ...tree, projects, tasks };
}
