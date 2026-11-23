import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "@/components/ui/toast.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import type { IProjectService, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import type { FrozenBox } from "./freeze.js";
import {
  clearLinkPorts,
  linkPortsMap,
  planDetach,
  planLink,
  portsFor,
  readLinkPorts,
  setLinkPorts,
  writeLinkPorts,
  type MapLinkNode,
  type MapLinkPort,
  type MapLinkRefusal,
} from "./map-links.js";

/**
 * Connect/disconnect actions of the map (T-261, K-97): a wire drag asks the pure
 * rules in `map-links.ts` what is allowed, then writes the upstream tree —
 * `saveProject({ parentId })` for a node and `moveTask` for a chat (T-268). The
 * synthetic Fungu store is gone. Positions are frozen across the change, so connecting
 * never moves a card (K-94).
 *
 * The stored ports (which edge each wire touches) stay Fungu display data in
 * `fungu:project-map:links`; a move made through the menu chooses no edge and keeps
 * the default right → left look.
 */

const REFUSAL_KEYS: Record<MapLinkRefusal, string> = {
  same: "toast.linkRefusedSame",
  "source-not-parent": "toast.linkRefusedParent",
  "target-not-child": "toast.linkRefusedChild",
  unknown: "toast.linkRefused",
  cycle: "toast.linkRefusedCycle",
  "cross-host": "toast.linkRefusedHost",
  "already-root": "toast.linkRefusedRoot",
};

/** The gesture asks these on every pointer move; keep them cheap and pure. */
export interface MapLinkRules {
  /** The card can start a wire (a node). */
  canSource(key: string): boolean;
  /** A wire from `sourceKey` may end at `targetKey` (the target becomes the child). */
  canLink(sourceKey: string, targetKey: string): boolean;
  /** The wire pointing at this card can be pulled off. */
  canDetach(childKey: string): boolean;
  portsOf(childKey: string): { from: MapLinkPort; to: MapLinkPort };
}

/** One card of the map as the rules see it, keyed by its map key. */
function linkNodesOf(tree: ProjectTree): Map<string, MapLinkNode> {
  const keyById = new Map<string, string>();
  for (const project of tree.projects) {
    if (!project.deleted) keyById.set(project.id, projectKey(project));
  }
  const nodes = new Map<string, MapLinkNode>();
  for (const project of tree.projects) {
    if (project.deleted) continue;
    const key = projectKey(project);
    nodes.set(key, {
      key,
      kind: "node",
      projectId: project.id,
      parentKey: project.parentId ? (keyById.get(project.parentId) ?? null) : null,
      hostId: project.hostId,
    });
  }
  for (const task of tree.tasks) {
    const key = `task:${task.taskId}`;
    nodes.set(key, {
      key,
      kind: "task",
      ...(task.projectId ? { projectId: task.projectId } : {}),
      parentKey: task.projectId ? (keyById.get(task.projectId) ?? null) : null,
      hostId: task.hostId,
    });
  }
  return nodes;
}

export function useMapLinkActions({
  tree,
  projectService,
  refresh,
  snapshotPositions,
  scheduleFreeze,
  expandBranch,
  freezeCamera,
}: {
  tree: ProjectTree;
  projectService?: IProjectService;
  /** Re-read the project tree after the write. */
  refresh(): Promise<unknown>;
  /** Displayed positions right now: the freeze snapshot. */
  snapshotPositions(): Map<string, FrozenBox>;
  scheduleFreeze(snapshot: Map<string, FrozenBox>): void;
  /** Opens the branch that now holds the child, so the new wire is visible. */
  expandBranch(keys: readonly string[]): void;
  /**
   * Capture the camera now and hand back a restore function. A connect must not move
   * the camera either (K-94); the refit of the refreshed tree can start before the
   * data lands, so the camera is put back explicitly instead of only skipping one fit.
   */
  freezeCamera(): () => void;
}) {
  const { intl } = useZCodeIntl();
  const t = useCallback(
    (id: string, values?: Record<string, string | number>) =>
      intl.formatMessage({ id: `map.${id}` }, values),
    [intl],
  );
  const confirm = useConfirmDialog();

  const [portsState, setPortsState] = useState(readLinkPorts);
  useEffect(() => {
    writeLinkPorts(portsState);
  }, [portsState]);

  const nodes = useMemo(() => linkNodesOf(tree), [tree]);
  const ports = useMemo(() => linkPortsMap(portsState), [portsState]);

  const nameOf = useCallback(
    (key: string): string => {
      if (key.startsWith("task:")) {
        const taskId = key.slice("task:".length);
        return tree.tasks.find((item) => item.taskId === taskId)?.title?.trim() || key;
      }
      return tree.projects.find((item) => projectKey(item) === key)?.name ?? key;
    },
    [tree],
  );

  const refuse = useCallback(
    (reason: MapLinkRefusal) => {
      toast(t(REFUSAL_KEYS[reason]), { variant: "warning", position: "bottom-center" });
    },
    [t],
  );

  const rules = useMemo<MapLinkRules>(
    () => ({
      canSource(key) {
        return nodes.get(key)?.kind === "node";
      },
      canLink(sourceKey, targetKey) {
        return planLink(nodes, sourceKey, targetKey).ok;
      },
      canDetach(childKey) {
        return planDetach(nodes, childKey).ok;
      },
      portsOf(childKey) {
        return portsFor(portsState, childKey);
      },
    }),
    [nodes, portsState],
  );

  /** Move a chat into another node, asking for `addMissingRoot` like the menu move. */
  const moveChat = useCallback(
    async (taskId: string, projectId: string, hostId: string) => {
      const task = tree.tasks.find((item) => item.taskId === taskId);
      if (!task || !projectService) return false;
      const ref = {
        workspacePath: task.workspacePath,
        workspaceIdentity: task.workspaceIdentity,
        taskId: task.taskId,
      };
      try {
        await projectService.moveTask({ task: ref, projectId, hostId });
      } catch (cause) {
        if (!String(cause).includes("project.root-confirmation-required")) throw cause;
        const addRoot = await confirm({
          intent: "project-map-link-root",
          title: t("confirm.addRootTitle"),
          description: task.workspacePath,
          confirmLabel: t("confirm.addRoot"),
        });
        if (!addRoot) return false;
        await projectService.moveTask({ task: ref, projectId, hostId, addMissingRoot: true });
      }
      return true;
    },
    [tree.tasks, projectService, confirm, t],
  );

  /**
   * Make `targetKey` a child of `sourceKey` (re-parenting when it already has one).
   * The ports are the edges the gesture started and ended on; the positions freeze
   * across the tree change.
   */
  const link = useCallback(
    (sourceKey: string, targetKey: string, from: MapLinkPort, to: MapLinkPort) => {
      const plan = planLink(nodes, sourceKey, targetKey);
      if (!plan.ok) {
        refuse(plan.reason);
        return;
      }
      if (!projectService) return;
      void (async () => {
        const snapshot = snapshotPositions();
        const restoreCamera = freezeCamera();
        try {
          if (plan.kind === "chat-in-node") {
            const moved = await moveChat(plan.taskId, plan.parentId, plan.hostId);
            if (!moved) return;
          } else {
            await projectService.saveProject({
              id: plan.childId,
              hostId: plan.hostId,
              parentId: plan.parentId,
            });
          }
          setPortsState((current) => setLinkPorts(current, plan.childKey, { from, to }));
          expandBranch([plan.parentKey]);
          await refresh();
          scheduleFreeze(snapshot);
          restoreCamera();
          toast(
            t("toast.linked", { name: nameOf(plan.childKey), target: nameOf(plan.parentKey) }),
            { position: "bottom-center" },
          );
        } catch (error) {
          restoreCamera();
          logger.error("[project-map] link failed", { sourceKey, targetKey, error });
          toast(t("toast.linkFailed"), { variant: "warning", position: "bottom-center" });
        }
      })();
    },
    [
      nodes,
      refuse,
      projectService,
      snapshotPositions,
      freezeCamera,
      moveChat,
      expandBranch,
      refresh,
      scheduleFreeze,
      t,
      nameOf,
    ],
  );

  /** Pull the wire off a node: it goes back to the root (`parentId = null`). */
  const detach = useCallback(
    (childKey: string) => {
      const plan = planDetach(nodes, childKey);
      if (!plan.ok) {
        if (plan.reason !== "already-root") refuse(plan.reason);
        return;
      }
      if (!projectService) return;
      void (async () => {
        const snapshot = snapshotPositions();
        const restoreCamera = freezeCamera();
        try {
          await projectService.saveProject({
            id: plan.childId,
            hostId: plan.hostId,
            parentId: null,
          });
          setPortsState((current) => clearLinkPorts(current, childKey));
          await refresh();
          scheduleFreeze(snapshot);
          restoreCamera();
          toast(t("toast.linkDetached", { name: nameOf(childKey) }), {
            position: "bottom-center",
          });
        } catch (error) {
          restoreCamera();
          logger.error("[project-map] detach failed", { childKey, error });
          toast(t("toast.linkFailed"), { variant: "warning", position: "bottom-center" });
        }
      })();
    },
    [
      nodes,
      refuse,
      projectService,
      snapshotPositions,
      freezeCamera,
      refresh,
      scheduleFreeze,
      t,
      nameOf,
    ],
  );

  return { rules, link, detach, ports };
}
