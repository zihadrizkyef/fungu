import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { MAP_UNASSIGNED_KEY } from "./model.js";
import {
  claimChat,
  groupById,
  moveGroup,
  moveProjectToGroup,
  releaseChat,
  type MapGroupState,
} from "./group-store.js";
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
import type { FrozenBox } from "./freeze.js";

/**
 * Connect/disconnect actions of the map (T-261): a wire drag asks the pure rules in
 * `map-links.ts` what is allowed, then mutates the Fungu group store through
 * `useMapGroups().apply`. Positions are frozen across the change (`useMapFreeze`), so
 * connecting never moves a card.
 *
 * The ports (which edge each wire touches) live here as Fungu display data; they are
 * not part of the group store, because a move made through the menu does not choose
 * an edge and keeps the default right → left look.
 */

const REFUSAL_KEYS: Record<MapLinkRefusal, string> = {
  same: "toast.linkRefusedSame",
  "source-not-parent": "toast.linkRefusedParent",
  "target-not-child": "toast.linkRefusedChild",
  unknown: "toast.linkRefused",
  cycle: "toast.linkRefusedCycle",
  "group-holds-project": "toast.linkRefusedProject",
  "project-in-project": "toast.linkRefusedProject",
  "chat-scope": "toast.linkRefusedChat",
  "chat-under-project": "toast.linkRefusedChat",
  "already-root": "toast.linkRefusedRoot",
};

/** The gesture asks these on every pointer move; keep them cheap and pure. */
export interface MapLinkRules {
  /** The card can start a wire (a group or a project). */
  canSource(key: string): boolean;
  /** A wire from `sourceKey` may end at `targetKey` (the target becomes the child). */
  canLink(sourceKey: string, targetKey: string): boolean;
  /** The wire pointing at this card can be pulled off. */
  canDetach(childKey: string): boolean;
  portsOf(childKey: string): { from: MapLinkPort; to: MapLinkPort };
}

export function useMapLinkActions({
  state,
  apply,
  tree,
  snapshotPositions,
  scheduleFreeze,
  expandBranch,
  keepCamera,
}: {
  state: MapGroupState;
  /** Applies a pure group-store update; false when it refused / changed nothing. */
  apply(updater: (current: MapGroupState) => MapGroupState): boolean;
  tree: ProjectTree;
  /** Displayed positions right now: the freeze snapshot. */
  snapshotPositions(): Map<string, FrozenBox>;
  scheduleFreeze(snapshot: Map<string, FrozenBox>): void;
  /** Opens the branch that now holds the child, so the new wire is visible. */
  expandBranch(keys: readonly string[]): void;
  /** Skip the automatic refit: a connect must not move the camera either. */
  keepCamera(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = useCallback(
    (id: string, values?: Record<string, string | number>) =>
      intl.formatMessage({ id: `map.${id}` }, values),
    [intl],
  );

  const [portsState, setPortsState] = useState(readLinkPorts);
  useEffect(() => {
    writeLinkPorts(portsState);
  }, [portsState]);

  /** Map key → what the rules need to know. */
  const factsOf = useCallback(
    (key: string): MapLinkNode | null => {
      if (key.startsWith("group:")) {
        return { key, kind: "group", groupId: key.slice("group:".length) };
      }
      if (key.startsWith("task:")) {
        const taskId = key.slice("task:".length);
        const task = tree.tasks.find((item) => item.taskId === taskId);
        return {
          key,
          kind: "task",
          taskId,
          projectKey: task?.projectId
            ? projectKey({ id: task.projectId, hostId: task.hostId })
            : MAP_UNASSIGNED_KEY,
        };
      }
      if (key === MAP_UNASSIGNED_KEY) {
        return { key, kind: "project", projectKey: MAP_UNASSIGNED_KEY };
      }
      const project = tree.projects.find((item) => projectKey(item) === key);
      if (project) return { key, kind: "project", projectKey: key };
      return null;
    },
    [tree],
  );

  const nameOf = useCallback(
    (key: string): string => {
      if (key === MAP_UNASSIGNED_KEY) return t("unassigned");
      if (key.startsWith("group:")) {
        return groupById(state, key.slice("group:".length))?.name ?? t("group.fallbackName");
      }
      if (key.startsWith("task:")) {
        const taskId = key.slice("task:".length);
        return tree.tasks.find((item) => item.taskId === taskId)?.title?.trim() || key;
      }
      return tree.projects.find((item) => projectKey(item) === key)?.name ?? key;
    },
    [state, tree, t],
  );

  const ports = useMemo(() => linkPortsMap(portsState), [portsState]);

  const rules = useMemo<MapLinkRules>(
    () => ({
      canSource(key) {
        const node = factsOf(key);
        return node?.kind === "group" || node?.kind === "project";
      },
      canLink(sourceKey, targetKey) {
        const source = factsOf(sourceKey);
        const target = factsOf(targetKey);
        if (!source || !target) return false;
        return planLink(state, source, target).ok;
      },
      canDetach(childKey) {
        const node = factsOf(childKey);
        return node ? planDetach(state, node).ok : false;
      },
      portsOf(childKey) {
        return portsFor(portsState, childKey);
      },
    }),
    [factsOf, state, portsState],
  );

  const refuse = useCallback(
    (reason: MapLinkRefusal) => {
      toast(t(REFUSAL_KEYS[reason]), { variant: "warning", position: "bottom-center" });
    },
    [t],
  );

  /**
   * Make `targetKey` a child of `sourceKey` (re-parenting when it already has one).
   * The ports are the edges the gesture started and ended on; the positions freeze
   * before the forest changes.
   */
  const link = useCallback(
    (sourceKey: string, targetKey: string, from: MapLinkPort, to: MapLinkPort): boolean => {
      const source = factsOf(sourceKey);
      const target = factsOf(targetKey);
      if (!source || !target) return false;
      const plan = planLink(state, source, target);
      if (!plan.ok) {
        refuse(plan.reason);
        return false;
      }
      const snapshot = snapshotPositions();
      const changed = apply((current) => {
        switch (plan.kind) {
          case "group-under-group":
            return moveGroup(current, plan.childGroupId, {
              kind: "group",
              id: plan.parentGroupId,
            });
          case "group-under-project":
            return moveGroup(current, plan.groupId, {
              kind: "project",
              projectKey: plan.projectKey,
            });
          case "project-under-group":
            return moveProjectToGroup(current, plan.projectKey, plan.groupId);
          case "chat-in-group":
            return claimChat(current, plan.taskId, plan.groupId);
        }
      });
      // A valid plan can still be a no-op (the chat is already in that group); the
      // edge the user drew is stored anyway, but there is nothing to freeze.
      if (changed) {
        scheduleFreeze(snapshot);
        keepCamera();
      }
      setPortsState((current) => setLinkPorts(current, plan.childKey, { from, to }));
      expandBranch([plan.parentKey]);
      toast(
        t("toast.linked", { name: nameOf(plan.childKey), target: nameOf(plan.parentKey) }),
        { position: "bottom-center" },
      );
      return true;
    },
    [apply, expandBranch, factsOf, keepCamera, nameOf, refuse, scheduleFreeze, snapshotPositions, state, t],
  );

  /** Pull the wire off a card: back to the top level (chart: back under its project). */
  const detach = useCallback(
    (childKey: string): boolean => {
      const node = factsOf(childKey);
      if (!node) return false;
      const plan = planDetach(state, node);
      if (!plan.ok) {
        if (plan.reason !== "already-root") refuse(plan.reason);
        return false;
      }
      const snapshot = snapshotPositions();
      const changed = apply((current) => {
        switch (plan.kind) {
          case "group-to-root":
            return moveGroup(current, plan.groupId, { kind: "root" });
          case "project-to-root":
            return moveProjectToGroup(current, plan.projectKey, null);
          case "chat-release":
            return releaseChat(current, plan.taskId);
        }
      });
      if (!changed) return false;
      scheduleFreeze(snapshot);
      keepCamera();
      setPortsState((current) => clearLinkPorts(current, childKey));
      toast(t("toast.linkDetached", { name: nameOf(childKey) }), { position: "bottom-center" });
      return true;
    },
    [apply, factsOf, keepCamera, nameOf, refuse, scheduleFreeze, snapshotPositions, state, t],
  );

  return { rules, link, detach, ports };
}
