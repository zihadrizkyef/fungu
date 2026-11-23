import { useCallback, useMemo, useState } from "react";
import { toast } from "@/components/ui/toast.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import type { IProjectService, ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { descendantProjectIds } from "./map-delete.js";
import type { MapProject } from "./model.js";

/**
 * "Pindahkan ke…" of the map (T-184, T-268), split out of `useMapNodeActions` to
 * keep that hook under the 800-line gate.
 *
 * A node moves through `saveProject({ parentId })` (K-97 model 2) and a chat through
 * `moveTask` (model 9). Node targets exclude the node itself and its descendants,
 * because the repository refuses cycles; "Akar" is the `parentId: null` choice.
 */

export type MapMoveRequest =
  | {
      kind: "chat";
      /** Chat keys moving. */
      keys: string[];
      hostId: string;
      /** Project key the chats live in now, so the picker marks "sekarang di sini". */
      currentKey: string | null;
    }
  | {
      kind: "node";
      /** The node's map key. */
      key: string;
      /** Upstream project id, what `saveProject` takes. */
      nodeId: string;
      name: string;
      hostId: string;
      /** Parent project key right now; null means the node sits at the root. */
      currentKey: string | null;
    };

export interface MapNodeMoveOptions {
  projects: readonly VirtualProject[];
  projectService?: IProjectService;
  /** Upstream tasks behind the given card keys. */
  tasksOf(keys: readonly string[]): ProjectTask[];
  refreshTree(): Promise<void>;
  fail(id: string, error: unknown, context: Record<string, unknown>): void;
  t(id: string, values?: Record<string, string | number>): string;
}

export function useMapNodeMove({
  projects,
  projectService,
  tasksOf,
  refreshTree,
  fail,
  t,
}: MapNodeMoveOptions) {
  const confirm = useConfirmDialog();
  const [move, setMove] = useState<MapMoveRequest | null>(null);

  /** Move targets: live projects, minus the node and its own subtree when moving one. */
  const moveTargets = useMemo<MapProject[]>(() => {
    const excluded = new Set<string>();
    if (move?.kind === "node") {
      excluded.add(move.nodeId);
      for (const id of descendantProjectIds(projects, move.nodeId)) excluded.add(id);
    }
    return projects
      .filter((project) => !project.deleted && !excluded.has(project.id))
      .map((project) => ({
        key: projectKey(project),
        id: project.id,
        hostId: project.hostId,
        name: project.name,
        pinned: project.pinned,
        online: true,
        totalChats: 0,
        doneCount: 0,
        ...(project.parentId ? { parentId: project.parentId } : {}),
        tasks: [],
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [projects, move]);

  const openMove = useCallback((request: MapMoveRequest) => setMove(request), []);
  const closeMove = useCallback(() => setMove(null), []);

  /** Chat move: upstream asks for `addMissingRoot` when the target has no such folder. */
  const moveChats = useCallback(
    async (request: Extract<MapMoveRequest, { kind: "chat" }>, target: MapProject) => {
      const tasks = tasksOf(request.keys);
      if (!tasks.length || !projectService) return;
      for (const task of tasks) {
        const ref = {
          workspacePath: task.workspacePath,
          workspaceIdentity: task.workspaceIdentity,
          taskId: task.taskId,
        };
        try {
          await projectService.moveTask({
            task: ref,
            projectId: target.id,
            hostId: target.hostId,
          });
        } catch (cause) {
          if (!String(cause).includes("project.root-confirmation-required")) throw cause;
          const addRoot = await confirm({
            intent: "project-map-move-root",
            title: t("confirm.addRootTitle"),
            description: task.workspacePath,
            confirmLabel: t("confirm.addRoot"),
          });
          if (!addRoot) return;
          await projectService.moveTask({
            task: ref,
            projectId: target.id,
            hostId: target.hostId,
            addMissingRoot: true,
          });
        }
      }
      await refreshTree();
      toast(t("toast.moved", { count: tasks.length, name: target.name }), {
        position: "bottom-center",
      });
    },
    [tasksOf, projectService, confirm, t, refreshTree],
  );

  const pickMoveTarget = useCallback(
    async (target: MapProject) => {
      const request = move;
      setMove(null);
      if (!request || !projectService) return;
      try {
        if (request.kind === "node") {
          await projectService.saveProject({
            id: request.nodeId,
            hostId: request.hostId,
            parentId: target.id,
          });
          await refreshTree();
          toast(t("toast.movedNode", { name: request.name, target: target.name }), {
            position: "bottom-center",
          });
          return;
        }
        await moveChats(request, target);
      } catch (error) {
        fail("toast.moveFailed", error, { target: target.key });
      }
    },
    [move, projectService, refreshTree, t, moveChats, fail],
  );

  /** "Akar" of a node move: `parentId = null` (K-97 model 2). */
  const pickMoveRoot = useCallback(async () => {
    const request = move;
    setMove(null);
    if (request?.kind !== "node" || !projectService) return;
    try {
      await projectService.saveProject({
        id: request.nodeId,
        hostId: request.hostId,
        parentId: null,
      });
      await refreshTree();
      toast(t("toast.movedNode", { name: request.name, target: t("move.root") }), {
        position: "bottom-center",
      });
    } catch (error) {
      fail("toast.moveFailed", error, { target: null });
    }
  }, [move, projectService, refreshTree, t, fail]);

  return { move, moveTargets, openMove, closeMove, pickMoveTarget, pickMoveRoot };
}
