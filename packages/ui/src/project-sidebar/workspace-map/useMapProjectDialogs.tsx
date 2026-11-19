import { useCallback, useRef, useState, type ReactNode } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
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
import { MAP_UNASSIGNED_KEY } from "./model.js";

/**
 * Mount the upstream project dialogs for the map (T-181).
 *
 * Creating a project from the map has no chat draft to bind, so `onCreateTask` stays a
 * no-op unless the caller passes the shell's handler; the new project simply appears on
 * the map after `refresh`. Editing resolves the card key back to its upstream project,
 * which also carries the delete action, so the map does not need its own confirm flow.
 *
 * T-238: a double click on the empty canvas creates a free node instead, so the
 * "new project" dialog is only reachable from the toolbar and the root card menu.
 */

const ignoreCreateTask: ProjectSidebarProps["onCreateTask"] = () => {};

export function useMapProjectDialogs({
  workspacePath,
  workspaceIdentity,
  allowDeviceManagement = false,
}: {
  workspacePath: string;
  workspaceIdentity?: string;
  onCreateTask?: ProjectSidebarProps["onCreateTask"];
  allowDeviceManagement?: boolean;
}): {
  /** Toolbar action and root card menu: open the "new project" dialog. */
  openCreate(): void;
  /** Project card action: open the editor for one map key. */
  openEdit(key: string): void;
  /** Card folder icon: the project editor, or a hint for "Tanpa proyek" (T-258). */
  openFolder(key: string): void;
  /** Dialog element, or null when nothing is open. */
  dialogs: ReactNode;
} {
  const { tree, availability, directory, service, remoteService, refresh } = useProjectDirectory();
  const [request, setRequest] = useState<MapProjectDialogRequest | null>(null);
  const savedRef = useRef(false);

  const openCreate = useCallback(() => {
    savedRef.current = false;
    setRequest({ kind: "create" });
  }, []);
  const openEdit = useCallback((key: string) => setRequest({ kind: "edit", key }), []);
  const { intl } = useZCodeIntl();
  // "Tanpa proyek" is no upstream project and its chats keep their own folders, so its
  // folder icon explains that and offers "Proyek baru…" instead (T-258).
  const openFolder = useCallback(
    (key: string) => {
      if (key !== MAP_UNASSIGNED_KEY) return openEdit(key);
      toast(intl.formatMessage({ id: "map.toast.unassignedFolder" }), {
        position: "bottom-center",
        // Only the notice variants draw the action button.
        variant: "info",
        actionLabel: intl.formatMessage({ id: "map.menu.newProject" }),
        onAction: openCreate,
      });
    },
    [intl, openEdit, openCreate],
  );
  const close = useCallback(() => {
    setRequest(null);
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
        // Always a no-op: ProjectCreation otherwise jumps into a new chat draft after
        // saving, but a node created from the map must stay on the map.
        onCreateTask={ignoreCreateTask}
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

  return { openCreate, openEdit, openFolder, dialogs };
}
