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

/**
 * Fungu: kunci project pemilik chat, dipakai untuk mewarisi tanda Nanti project ke chat-nya
 * (docs/fungu/chat-nanti.md). Chat tanpa project mengembalikan null.
 */
export function taskProjectKey(task: Pick<ProjectTask, "hostId" | "projectId">): string | null {
  return task.projectId === null ? null : projectKey({ id: task.projectId, hostId: task.hostId });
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
 * tetap memakai tree asli. Chat tampil bila sedang dibuka (`activeTask`), atau bila difokuskan
 * dan project-nya ikut difokuskan; project tampil bila difokuskan atau memiliki chat yang tampil.
 *
 * Fungu: centang chat di project yang tidak dicentang tetap tersimpan (dialog Fokus menonaktifkan
 * kotaknya), tetapi tidak boleh membuat project itu muncul. Sebelumnya chat seperti ini ikut
 * menarik project-nya ke sidebar dan kanvas (mis. project "Fungu" tanpa chat tampil).
 */
export function applyProjectFocus(
  tree: ProjectTree,
  focus: ProjectFocusState,
  activeTask: ActiveTaskRef | null,
): ProjectTree {
  const focusedProjects = new Set(focus.focusedProjects);
  const focusedTasks = new Set(focus.focusedTasks);
  const knownProjects = new Set(tree.projects.map(projectKey));
  // Project yang sudah tidak ada di tree (dihapus/hilang) tidak menahan chat fokusnya, sama
  // seperti kanvas yang tetap menampilkan chat fokus tanpa baris project.
  const projectGated = (task: ProjectTask) =>
    task.projectId !== null &&
    knownProjects.has(projectKey({ id: task.projectId, hostId: task.hostId })) &&
    !focusedProjects.has(projectKey({ id: task.projectId, hostId: task.hostId }));
  // Fungu: chat yang diarsip tidak pernah tampil dan tidak bisa diuncentang di dialog Fokus
  // (dialog dan kanvas melewatinya). Jika masih menahan project di sidebar, project itu muncul
  // tanpa chat dan user tidak punya jalan untuk melepasnya. Maka chat arsip dilewati di sini.
  const tasks = tree.tasks.filter(
    (task) =>
      !task.archived &&
      (isActiveTask(task, activeTask) ||
        (focusedTasks.has(taskFocusKey(task)) && !projectGated(task))),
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

/**
 * Fungu: aturan fokus khusus kanvas (docs/fungu/kanvas.md §Isi).
 *
 * `applyProjectFocus` sengaja masih membawa chat yang sedang dibuka beserta project pemiliknya
 * supaya sidebar bisa menunjukkan posisi user. Kanvas tidak memakai pengecualian itu: project yang
 * tidak difokuskan harus hilang bersama node chat-nya. Sebelumnya chat yang sedang dibuka menahan
 * project tidak-fokus di kanvas (node project muncul lagi lewat pemilik chat), sehingga kanvas
 * tidak lagi mencerminkan daftar fokus.
 */
export function applyCanvasProjectFocus(
  tree: ProjectTree,
  focusedProjects: readonly string[],
): ProjectTree {
  const focused = new Set(focusedProjects);
  const knownProjects = new Set(tree.projects.map(projectKey));
  const tasks = tree.tasks.filter((task) => {
    if (task.projectId === null) return true;
    const key = projectKey({ id: task.projectId, hostId: task.hostId });
    // Project yang sudah dihapus tidak punya baris yang bisa difokuskan; chat-nya tetap tampil di
    // node "Tanpa proyek" seperti perilaku kanvas sebelumnya.
    return focused.has(key) || !knownProjects.has(key);
  });
  const projects = tree.projects.filter((project) => focused.has(projectKey(project)));
  if (projects.length === tree.projects.length && tasks.length === tree.tasks.length) return tree;
  return { ...tree, projects, tasks };
}
