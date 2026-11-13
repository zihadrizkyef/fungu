import { useCallback, useRef, useState, type ReactNode } from "react";
import type { ProjectSidebarProps } from "@/project-sidebar/contract.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import { ProjectCreation } from "@/project-sidebar/ProjectCreation.js";
import { ProjectEditor } from "@/project-sidebar/ProjectEditor.js";
import { projectKey } from "@/project-sidebar/view.js";
import type { MapPoint } from "./map-interactions.js";
import {
  findEditableProject,
  projectParentOptions,
  type MapProjectDialogRequest,
} from "./project-dialogs.js";

/**
 * Mount the upstream project dialogs for the map (T-181).
 *
 * Creating a project from the map has no chat draft to bind, so `onCreateTask` stays a
 * no-op unless the caller passes the shell's handler; the new project simply appears on
 * the map after `refresh`. Editing resolves the card key back to its upstream project,
 * which also carries the delete action, so the map does not need its own confirm flow.
 *
 * T-194: a double click on the empty canvas opens the same dialog and remembers the
 * world point, plus the projects that existed before. Once the new project shows up in
 * the tree, the caller places its card on that point (legacy T-073 trick); the map
 * clears the request with `clearPlacement()`.
 */

const ignoreCreateTask: ProjectSidebarProps["onCreateTask"] = () => {};

export interface MapPlacementRequest {
  /** World point of the double click that opened the dialog. */
  point: MapPoint;
  /** Project keys that already existed, so the new one can be spotted. */
  known: ReadonlySet<string>;
}

export function useMapProjectDialogs({
  workspacePath,
  workspaceIdentity,
  onCreateTask,
  allowDeviceManagement = false,
}: {
  workspacePath: string;
  workspaceIdentity?: string;
  onCreateTask?: ProjectSidebarProps["onCreateTask"];
  allowDeviceManagement?: boolean;
}): {
  /** Toolbar action or background double click: open the "new project" dialog. */
  openCreate(point?: MapPoint): void;
  /** Project card action: open the editor for one map key. */
  openEdit(key: string): void;
  /** Dialog element, or null when nothing is open. */
  dialogs: ReactNode;
  /** Pending "place the new project here" request, if any. */
  placement: MapPlacementRequest | null;
  clearPlacement(): void;
} {
  const { tree, availability, directory, service, remoteService, refresh } = useProjectDirectory();
  const [request, setRequest] = useState<MapProjectDialogRequest | null>(null);
  const [placement, setPlacement] = useState<MapPlacementRequest | null>(null);
  // `onClose` also fires after a save; only a cancel should drop the placement.
  const savedRef = useRef(false);

  const openCreate = useCallback(
    (point?: MapPoint) => {
      savedRef.current = false;
      setRequest({ kind: "create" });
      setPlacement(
        point
          ? { point, known: new Set(tree.projects.map((project) => projectKey(project))) }
          : null,
      );
    },
    [tree.projects],
  );
  const openEdit = useCallback((key: string) => setRequest({ kind: "edit", key }), []);
  const clearPlacement = useCallback(() => setPlacement(null), []);
  const close = useCallback(() => {
    setRequest(null);
    if (!savedRef.current) setPlacement(null);
  }, []);
  const saved = useCallback(() => {
    savedRef.current = true;
    return refresh();
  }, [refresh]);

  let dialogs: ReactNode = null;
  if (request?.kind === "create" && service && remoteService) {
    dialogs = (
      <ProjectCreation
        workspacePath={workspacePath}
        workspaceIdentity={workspaceIdentity}
        onCreateTask={onCreateTask ?? ignoreCreateTask}
        projects={tree.projects}
        directory={directory}
        service={service}
        remoteService={remoteService}
        defaultDeviceId="local"
        allowDeviceManagement={allowDeviceManagement}
        onClose={close}
        onSaved={saved}
      />
    );
  } else if (request?.kind === "edit" && service) {
    const project = findEditableProject(tree, request.key);
    dialogs = project ? (
      <ProjectEditor
        key={projectKey(project)}
        project={project}
        host={directory.hosts.find((host) => host.id === project.hostId)}
        projects={projectParentOptions(tree, availability)}
        service={service}
        onClose={close}
        onSaved={saved}
        onDeleted={saved}
      />
    ) : null;
  }

  return { openCreate, openEdit, dialogs, placement, clearPlacement };
}
