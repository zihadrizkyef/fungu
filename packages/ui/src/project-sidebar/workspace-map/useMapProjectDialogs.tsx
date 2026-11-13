import { useCallback, useState, type ReactNode } from "react";
import type { ProjectSidebarProps } from "@/project-sidebar/contract.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import { ProjectCreation } from "@/project-sidebar/ProjectCreation.js";
import { ProjectEditor } from "@/project-sidebar/ProjectEditor.js";
import { projectKey } from "@/project-sidebar/view.js";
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
 */

const ignoreCreateTask: ProjectSidebarProps["onCreateTask"] = () => {};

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
  /** Toolbar action: open the "new project" dialog. */
  openCreate(): void;
  /** Project card action: open the editor for one map key. */
  openEdit(key: string): void;
  /** Dialog element, or null when nothing is open. */
  dialogs: ReactNode;
} {
  const { tree, availability, directory, service, remoteService, refresh } = useProjectDirectory();
  const [request, setRequest] = useState<MapProjectDialogRequest | null>(null);

  const openCreate = useCallback(() => setRequest({ kind: "create" }), []);
  const openEdit = useCallback((key: string) => setRequest({ kind: "edit", key }), []);
  const close = useCallback(() => setRequest(null), []);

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
        onSaved={refresh}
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
        onSaved={refresh}
        onDeleted={refresh}
      />
    ) : null;
  }

  return { openCreate, openEdit, dialogs };
}
