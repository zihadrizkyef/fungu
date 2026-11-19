import { useCallback, useState } from "react";
import { toast } from "@/components/ui/toast.js";
import type { IProjectService, ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { mapDeleteRequest, type MapDeletePrompt } from "./map-delete.js";

/**
 * The map's "Hapus selamanya" flow (T-195, T-260), split out of `useMapNodeActions`
 * so that hook stays under the 800-line gate.
 *
 * Nothing here owns task facts: chats go through the same `mutateProjectTask` the
 * upstream task list uses, and a project record goes through `IProjectService`
 * (a soft delete upstream, so "Pengaturan › Proyek" can restore the folder). The
 * confirmation lives in `MapDeleteDialog`; "Arsipkan saja" reuses the archive path
 * of `useMapNodeActions`.
 */

export interface MapDeleteActionsOptions {
  /** Upstream projects of the current tree. */
  projects: readonly VirtualProject[];
  /** Upstream tasks of the current tree, archived ones included. */
  tasks: readonly ProjectTask[];
  /** Upstream tasks behind the given card keys. */
  tasksOf(keys: readonly string[]): ProjectTask[];
  /** Permanent chat delete through the upstream mutation helper. */
  mutate(task: ProjectTask, mutation: { kind: "delete" }): Promise<unknown>;
  /** Drop the local session state of a deleted chat. */
  removeTaskState(workspacePath: string, taskId: string, workspaceIdentity?: string): void;
  /** Project service; a missing one leaves the project record alone. */
  projectService?: IProjectService;
  refreshTree(): Promise<void>;
  /** The map's archive path (undo toast included). */
  archiveTasks(keys: readonly string[]): Promise<void>;
  fail(id: string, error: unknown, context: Record<string, unknown>): void;
  t(id: string, values?: Record<string, string | number>): string;
}

export function useMapDeleteActions({
  projects,
  tasks,
  tasksOf,
  mutate,
  removeTaskState,
  projectService,
  refreshTree,
  archiveTasks,
  fail,
  t,
}: MapDeleteActionsOptions) {
  const [deletePrompt, setDeletePrompt] = useState<MapDeletePrompt | null>(null);

  const performDelete = useCallback(
    async (request: MapDeletePrompt) => {
      const chats = tasksOf(request.keys);
      try {
        for (const task of chats) {
          await mutate(task, { kind: "delete" });
          removeTaskState(task.workspacePath, task.taskId, task.workspaceIdentity);
        }
        // A project card leaves with its chats (T-260).
        for (const project of request.projects) {
          await projectService?.deleteProject(project.id, project.hostId);
        }
        await refreshTree();
        const notify = (text: string) => toast(text, { position: "bottom-center" });
        const [only] = request.projects;
        if (request.projects.length === 1 && only) {
          notify(t("toast.projectDeleted", { name: only.name }));
        } else if (request.projects.length > 1) {
          notify(t("toast.projectsDeleted", { count: request.projects.length }));
        } else {
          notify(t("toast.deleted", { count: chats.length }));
        }
      } catch (error) {
        fail("toast.deleteFailed", error, { keys: request.keys });
      }
    },
    [tasksOf, mutate, removeTaskState, projectService, refreshTree, fail, t],
  );

  /** Ask first: the map's own dialog also offers "Arsipkan saja". */
  const deleteTasks = useCallback(
    (keys: readonly string[]) => {
      const request = mapDeleteRequest({ keys, projects, tasks });
      if (request) setDeletePrompt(request);
    },
    [projects, tasks],
  );
  const cancelDelete = useCallback(() => setDeletePrompt(null), []);
  const confirmDelete = useCallback(() => {
    const request = deletePrompt;
    setDeletePrompt(null);
    if (request) void performDelete(request);
  }, [deletePrompt, performDelete]);
  /** "Arsipkan saja": the safer path, with the same undo toast as the menu archive. */
  const archiveInstead = useCallback(() => {
    const request = deletePrompt;
    setDeletePrompt(null);
    if (request) void archiveTasks(request.keys);
  }, [deletePrompt, archiveTasks]);

  return { deletePrompt, deleteTasks, cancelDelete, confirmDelete, archiveInstead };
}
