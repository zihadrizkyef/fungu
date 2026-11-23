import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "@/components/ui/toast.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.js";
import { useOptionalPlatform } from "@/hooks/usePlatform.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ProjectSidebarProps } from "@/project-sidebar/contract.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import { ProjectCreation } from "@/project-sidebar/ProjectCreation.js";
import { ProjectEditor } from "@/project-sidebar/ProjectEditor.js";
import { projectKey } from "@/project-sidebar/view.js";
import { MAP_UNASSIGNED_KEY, sameFolderPath } from "./model.js";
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
 * T-238: a double click on the empty canvas creates a free node instead, so the
 * "new project" dialog is only reachable from the toolbar and the root card menu.
 *
 * T-268: "Atur folder…" is the map's own dialog, because a folder is just
 * `projects.roots` (K-97 model 3) and the map does not need the full editor for it.
 * The folder is saved through `saveProject({ roots })`; an empty choice clears it.
 * One folder belongs to one node (model 5), so `project.root-owned-by-other` becomes
 * a toast naming the node that already uses it.
 */

const ignoreCreateTask: ProjectSidebarProps["onCreateTask"] = () => {};

interface FolderRequest {
  key: string;
  name: string;
  initial: string;
}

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
  /** Card folder icon and menu: the map's "Atur folder…" dialog (T-268). */
  openFolder(key: string): void;
  /** Dialog element, or null when nothing is open. */
  dialogs: ReactNode;
} {
  const { tree, availability, directory, service, remoteService, refresh } = useProjectDirectory();
  const [request, setRequest] = useState<MapProjectDialogRequest | null>(null);
  const [folderRequest, setFolderRequest] = useState<FolderRequest | null>(null);
  const savedRef = useRef(false);

  const openCreate = useCallback(() => {
    savedRef.current = false;
    setRequest({ kind: "create" });
  }, []);
  const openEdit = useCallback((key: string) => setRequest({ kind: "edit", key }), []);
  const { intl } = useZCodeIntl();
  const t = useCallback(
    (id: string, values?: Record<string, string | number>) =>
      intl.formatMessage({ id: `map.${id}` }, values),
    [intl],
  );

  /**
   * "Tanpa proyek" is no upstream project and its chats keep their own folders, so its
   * folder icon explains that and offers "Proyek baru…" instead (T-258). A node opens
   * the folder dialog with its own root as the starting value (an inherited folder is
   * not its own, so it is not pre-filled).
   */
  const openFolder = useCallback(
    (key: string) => {
      if (key === MAP_UNASSIGNED_KEY) {
        toast(intl.formatMessage({ id: "map.toast.unassignedFolder" }), {
          position: "bottom-center",
          // Only the notice variants draw the action button.
          variant: "info",
          actionLabel: intl.formatMessage({ id: "map.menu.newProject" }),
          onAction: openCreate,
        });
        return;
      }
      const project = tree.projects.find((item) => !item.deleted && projectKey(item) === key);
      if (!project) return;
      const own = project.roots.find((root) => root.isPrimary) ?? project.roots[0];
      setFolderRequest({ key, name: project.name, initial: own?.rootPath ?? "" });
    },
    [intl, tree.projects, openCreate],
  );

  /** Save (or clear) the node's own folder; the upstream service validates the path. */
  const saveFolder = useCallback(
    async (folder: string | null) => {
      const current = folderRequest;
      setFolderRequest(null);
      if (!current || !service) return;
      const project = tree.projects.find(
        (item) => !item.deleted && projectKey(item) === current.key,
      );
      if (!project) return;
      try {
        await service.saveProject({
          id: project.id,
          hostId: project.hostId,
          roots: folder ? [folder] : [],
        });
        toast(t(folder ? "folder.saved" : "folder.cleared"), { position: "bottom-center" });
        await refresh();
      } catch (error) {
        const message = String(error);
        if (message.includes("project.root-owned-by-other")) {
          const owner = folder
            ? tree.projects.find(
                (item) =>
                  !item.deleted &&
                  item.id !== project.id &&
                  item.roots.some((root) => sameFolderPath(root.rootPath, folder)),
              )
            : undefined;
          toast(owner ? t("folder.owned", { name: owner.name }) : t("folder.ownedOther"), {
            variant: "warning",
            position: "bottom-center",
          });
          return;
        }
        if (
          message.includes("project.directory-required") ||
          message.includes("project.absolute-path-required") ||
          message.includes("ENOENT")
        ) {
          toast(t("folder.notFound"), { variant: "warning", position: "bottom-center" });
          return;
        }
        toast(t("folder.failed"), { variant: "warning", position: "bottom-center" });
      }
    },
    [folderRequest, service, tree.projects, t, refresh],
  );

  const close = useCallback(() => {
    setRequest(null);
    setFolderRequest(null);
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

  return {
    openCreate,
    openEdit,
    openFolder,
    dialogs: (
      <>
        {dialogs}
        <MapFolderDialog
          request={folderRequest}
          onSave={(folder) => {
            void saveFolder(folder);
          }}
          onClose={() => setFolderRequest(null)}
        />
      </>
    ),
  };
}

/**
 * "Atur folder…" (T-174 → T-268): a plain path input, or the native folder picker
 * when the desktop shell offers one. Saving writes `projects.roots` through the
 * upstream service, so the folder is a real project root — not map-only data.
 */
function MapFolderDialog({
  request,
  onSave,
  onClose,
}: {
  request: { key: string; name: string; initial: string } | null;
  onSave(folder: string | null): void;
  onClose(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);
  const platform = useOptionalPlatform();
  const nativePicker = Boolean(platform?.selectDirectories);
  const [text, setText] = useState(request?.initial ?? "");
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    setText(request?.initial ?? "");
  }, [request]);

  /** Native folder picker (desktop); the chosen folder is saved right away. */
  const pick = async () => {
    if (!platform?.selectDirectories || picking) return;
    setPicking(true);
    try {
      const selected = await platform.selectDirectories();
      if (selected[0]) onSave(selected[0]);
    } catch {
      // Cancelled or failed: keep the dialog open, nothing changes.
    } finally {
      setPicking(false);
    }
  };

  return (
    <Dialog open={Boolean(request)} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="fungu-dialog" data-testid="project-map-folder-dialog">
        <div className="fungu-dialog-surface">
          <DialogHeader>
            <DialogTitle>{t("folder.title", { name: request?.name ?? "" })}</DialogTitle>
            <DialogDescription>{t("folder.hint")}</DialogDescription>
          </DialogHeader>
          {nativePicker ? (
            <div
              className="fungu-rename w-full"
              data-testid="project-map-folder-current"
              title={text || undefined}
              style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {text || t("folder.empty")}
            </div>
          ) : (
            <input
              className="fungu-rename w-full"
              data-no-drag="true"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              placeholder={t("folder.placeholder")}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onSave(text.trim() || null);
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  onClose();
                }
              }}
            />
          )}
          <div className="fungu-dialog-actions">
            {nativePicker && text ? (
              <button type="button" className="fungu-btn" onClick={() => onSave(null)}>
                {t("folder.clear")}
              </button>
            ) : null}
            <button type="button" className="fungu-btn" onClick={onClose}>
              {t("confirm.cancel")}
            </button>
            {nativePicker ? (
              <button
                type="button"
                className="fungu-btn fungu-btn-primary"
                disabled={picking}
                onClick={() => void pick()}
              >
                {t("folder.pick")}
              </button>
            ) : (
              <button
                type="button"
                className="fungu-btn fungu-btn-primary"
                onClick={() => onSave(text.trim() || null)}
              >
                {t("folder.save")}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
