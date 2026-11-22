import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "@/components/ui/toast.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useOptionalPlatform } from "@/hooks/usePlatform.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import { projectKey } from "@/project-sidebar/view.js";
import type { CreateTaskOptions } from "@/app-shell/types.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.js";
import {
  MAP_ROOT_KEY,
  MAP_UNASSIGNED_KEY,
  projectForFolder,
  projectPrimaryRootPath,
  sameFolderPath,
} from "./model.js";
import { groupKey } from "./map-forest.js";
import {
  claimChat,
  createGroup,
  deleteGroup,
  groupById,
  inheritedGroupFolder,
  moveGroup,
  moveProjectToGroup,
  readGroupState,
  renameGroup,
  setGroupPinned,
  scopeOfGroup,
  setGroupFolder,
  subtreeGroupIds,
  writeGroupState,
  type MapGroupParent,
  type MapGroupState,
} from "./group-store.js";
import type { MapMenuAction } from "./node-actions.js";

/**
 * Synthetic groups of the map (T-174, K-79): creation, rename, folder, move, delete
 * and chat claims, all stored in the Fungu display storage (`group-store.ts`).
 *
 * The upstream tree never learns about groups — this hook owns everything they
 * need. Menu actions for group and root cards are dispatched here
 * (`groupAction`), while task actions stay in `useMapNodeActions`; the rename
 * field itself is shared, so the hook reaches `startRename` through a ref that
 * `WorkspaceMap` fills after both hooks exist.
 */
export function useMapGroups({
  startRenameRef,
  expandBranchRef,
  enterBranch,
  openGroupPanel,
  onCreateTask,
  onCreateProject,
}: {
  /** Late-bound `useMapNodeActions().startRename`; new groups open it right away. */
  startRenameRef: React.RefObject<((key: string, options?: { fresh?: boolean }) => void) | null>;
  /** Late-bound expander: creating inside a folded container reveals it. */
  expandBranchRef: React.RefObject<((keys: readonly string[]) => void) | null>;
  /** "Masuk": the branch becomes the root of its own camera view (T-185). */
  enterBranch(key: string): void;
  /** "Semua chat di grup": the panel lists the whole subtree. */
  openGroupPanel(key: string): void;
  /** Shell's create-chat handler, the same one the project cards use. */
  onCreateTask?: (request?: CreateTaskOptions) => void;
  /** Root card "Proyek baru": the upstream project dialog (T-238). */
  onCreateProject?: () => void;
}) {
  const { intl } = useZCodeIntl();
  const { tree } = useProjectDirectory();
  const confirm = useConfirmDialog();
  const platform = useOptionalPlatform();
  const t = useCallback(
    (id: string, values?: Record<string, string | number>) =>
      intl.formatMessage({ id: `map.${id}` }, values),
    [intl],
  );

  const [state, setState] = useState<MapGroupState>(readGroupState);
  const [folderPrompt, setFolderPrompt] = useState<{
    key: string;
    name: string;
    initial: string;
  } | null>(null);
  const [moveRequest, setMoveRequest] = useState<{
    kind: "group" | "project";
    key: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    writeGroupState(state);
  }, [state]);

  const update = useCallback((updater: (current: MapGroupState) => MapGroupState) => {
    setState((current) => updater(current));
  }, []);

  /**
   * Low-level update for the connect gesture (T-261): the pure store returns the
   * same object when it refuses, and the caller needs to know so it can skip the
   * position freeze instead of pinning cards for a change that never happened.
   */
  const stateRef = useRef(state);
  stateRef.current = state;
  const apply = useCallback((updater: (current: MapGroupState) => MapGroupState): boolean => {
    const current = stateRef.current;
    const next = updater(current);
    if (next === current) return false;
    stateRef.current = next;
    setState(next);
    return true;
  }, []);

  const nameOf = useCallback(
    (key: string): string => {
      if (key === MAP_ROOT_KEY) return t("root");
      if (key === MAP_UNASSIGNED_KEY) return t("unassigned");
      if (key.startsWith("group:")) {
        return groupById(state, key.slice("group:".length))?.name ?? t("group.fallbackName");
      }
      return tree.projects.find((project) => projectKey(project) === key)?.name ?? key;
    },
    [state, tree.projects, t],
  );

  /** Create a group under `parent`; returns its map key so the caller can place it (T-238). */
  const createAt = useCallback(
    (parent: MapGroupParent): string => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `grp-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
      update((current) => createGroup(current, { id, name: t("group.fallbackName"), parent }));
      // A group created inside a folded project/group must become visible before
      // its inline rename can show (the card only exists when the parent is open).
      const containerKey =
        parent.kind === "group"
          ? groupKey(parent.id)
          : parent.kind === "project"
            ? parent.projectKey
            : null;
      if (containerKey && containerKey !== MAP_ROOT_KEY) expandBranchRef.current?.([containerKey]);
      // The new card starts in rename mode, like the legacy "node baru"; Esc on that
      // first rename removes it again (`discard`, T-242 R5).
      startRenameRef.current?.(groupKey(id), { fresh: true });
      return groupKey(id);
    },
    [update, t, startRenameRef, expandBranchRef],
  );

  const rename = useCallback(
    (key: string, name: string) => {
      const id = key.slice("group:".length);
      update((current) => renameGroup(current, id, name));
    },
    [update],
  );

  const remove = useCallback(
    async (key: string) => {
      const id = key.slice("group:".length);
      const group = groupById(state, id);
      if (!group) return;
      const ok = await confirm({
        intent: "project-map-group-delete",
        title: t("confirm.groupDeleteTitle", { name: group.name }),
        description: t("confirm.groupDeleteText"),
        confirmLabel: t("confirm.groupDelete"),
      });
      if (!ok) return;
      update((current) => deleteGroup(current, id));
      toast(t("toast.groupDeleted", { name: group.name }), { position: "bottom-center" });
    },
    [state, confirm, t, update],
  );

  /** Drop a group created a moment ago without asking: its first rename was cancelled. */
  const discard = useCallback(
    (key: string) => {
      if (!key.startsWith("group:")) return;
      const id = key.slice("group:".length);
      update((current) => deleteGroup(current, id));
    },
    [update],
  );

  const moveTo = useCallback(
    (key: string, targetGroupId: string | null) => {
      const id = key.slice("group:".length);
      const group = groupById(state, id);
      setMoveRequest(null);
      if (!group) return;
      const parent: MapGroupParent = targetGroupId
        ? { kind: "group", id: targetGroupId }
        : { kind: "root" };
      const next = moveGroup(state, id, parent);
      // The store returns the same object when it refused the move (cycles, a
      // group holding projects cannot move under a project).
      if (next === state) {
        toast(t("toast.groupMoveRefused"), { variant: "warning", position: "bottom-center" });
        return;
      }
      setState(next);
      const targetName = targetGroupId ? (groupById(state, targetGroupId)?.name ?? "") : t("root");
      toast(t("toast.groupMoved", { name: group.name, target: targetName }), {
        position: "bottom-center",
      });
    },
    [state, t],
  );

  const saveFolder = useCallback(
    (key: string, folder: string | null) => {
      const id = key.slice("group:".length);
      setFolderPrompt(null);
      update((current) => setGroupFolder(current, id, folder));
      toast(folder ? t("toast.folderSaved") : t("toast.folderCleared"), {
        position: "bottom-center",
      });
    },
    [t, update],
  );

  const claimChats = useCallback(
    (taskIds: readonly string[], groupId: string) => {
      let next = state;
      for (const taskId of taskIds) next = claimChat(next, taskId, groupId);
      if (next === state) return;
      setState(next);
      const target = groupById(state, groupId);
      toast(t("toast.chatGrouped", { count: taskIds.length, name: target?.name ?? "" }), {
        position: "bottom-center",
      });
    },
    [state, t],
  );

  /** "Tambah chat" from a group: scoped ones inherit the project and folder (T-265). */
  const addChat = useCallback(
    (key: string) => {
      if (!onCreateTask) return;
      const id = key.slice("group:".length);
      const group = groupById(state, id);
      if (!group) return;
      const scope = scopeOfGroup(state, id);
      const folder = inheritedGroupFolder(state, id);
      const scoped =
        scope && scope !== MAP_UNASSIGNED_KEY
          ? tree.projects.find((item) => projectKey(item) === scope)
          : undefined;
      // An unscoped group whose folder is a registered local project root still opens
      // that project, so the composer shows it as active instead of "Select project".
      const project = scoped ?? (folder ? projectForFolder(tree.projects, folder) : undefined);
      // The standard project flow opens the primary root fully validated (existence,
      // root availability, workspace identity). Prefer it whenever the folder agrees —
      // usually the group folder IS the project root. A remote scoped project cannot
      // use a local folder at all, so its folder keeps being dropped.
      if (
        project &&
        (!folder ||
          project.hostId !== "local" ||
          sameFolderPath(projectPrimaryRootPath(project) ?? "", folder))
      ) {
        onCreateTask({ projectId: project.id, hostId: project.hostId });
        return;
      }
      // Otherwise the group folder wins over the project root (legacy K-20
      // inheritance); a scoped local project still travels along inside
      // `targetWorkspace` so the composer binds the draft to it.
      const request: CreateTaskOptions = { projectId: null };
      if (folder)
        request.targetWorkspace = {
          workspacePath: folder,
          ...(project ? { projectId: project.id } : {}),
        };
      onCreateTask(request);
    },
    [state, tree.projects, onCreateTask],
  );

  const parentOf = useCallback(
    (key: string): { parent: MapGroupParent; label: string } => {
      if (key === MAP_ROOT_KEY) return { parent: { kind: "root" }, label: t("root") };
      if (key === MAP_UNASSIGNED_KEY) {
        return {
          parent: { kind: "project", projectKey: MAP_UNASSIGNED_KEY },
          label: t("unassigned"),
        };
      }
      if (key.startsWith("group:")) {
        return { parent: { kind: "group", id: key.slice("group:".length) }, label: nameOf(key) };
      }
      return { parent: { kind: "project", projectKey: key }, label: nameOf(key) };
    },
    [nameOf, t],
  );

  /**
   * Create a node inside the container named by a map key: the root card, a project
   * branch or a group. Double click on the canvas uses this (T-238): outside an
   * entered branch it lands at the top level, i.e. a node with no parent.
   */
  const createIn = useCallback(
    (containerKey: string): string => createAt(parentOf(containerKey).parent),
    [createAt, parentOf],
  );

  /** Menu dispatch for group and root cards (the task/project kinds stay behind). */
  const groupAction = useCallback(
    (action: MapMenuAction, key: string) => {
      // "Proyek baru" belongs to the upstream dialog, not to the group store (T-238).
      if (action === "new-project") {
        onCreateProject?.();
        return;
      }
      if (key === MAP_ROOT_KEY) {
        if (action === "add-group") createAt({ kind: "root" });
        return;
      }
      // Project and unassigned cards also create groups: their keys are not group keys.
      if (action === "add-group" && !key.startsWith("group:")) {
        createIn(key);
        return;
      }
      // Moving a PROJECT into a group arrives with the project key, not a group key.
      if (action === "move-project") {
        const project = tree.projects.find((item) => projectKey(item) === key);
        if (project) setMoveRequest({ kind: "project", key, name: project.name });
        return;
      }
      if (!key.startsWith("group:")) return;
      switch (action) {
        case "enter-project":
          enterBranch(key);
          return;
        case "add-chat":
          addChat(key);
          return;
        case "add-group": {
          createIn(key);
          return;
        }
        case "rename":
          startRenameRef.current?.(key);
          return;
        case "pin": {
          const id = key.slice("group:".length);
          const group = groupById(state, id);
          if (group) update((current) => setGroupPinned(current, id, !group.pinned));
          return;
        }
        case "set-folder": {
          const group = groupById(state, key.slice("group:".length));
          if (!group) return;
          // A native picker exists: skip the dialog, open the picker right away.
          if (platform?.selectDirectories) {
            void platform
              .selectDirectories()
              .then((selected) => {
                if (selected[0]) saveFolder(key, selected[0]);
              })
              .catch(() => undefined);
            return;
          }
          setFolderPrompt({ key, name: group.name, initial: group.folder ?? "" });
          return;
        }
        case "move": {
          const group = groupById(state, key.slice("group:".length));
          if (group) setMoveRequest({ kind: "group", key, name: group.name });
          return;
        }
        case "all-chats":
          openGroupPanel(key);
          return;
        case "delete":
          void remove(key);
          return;
        default:
          return;
      }
    },
    [
      addChat,
      createAt,
      createIn,
      enterBranch,
      onCreateProject,
      openGroupPanel,
      platform,
      remove,
      saveFolder,
      state,
      startRenameRef,
      t,
      tree.projects,
      update,
    ],
  );

  /** Group targets for the move dialog of a GROUP card: any group but its subtree. */
  const groupMoveTargets = useCallback(
    (key: string) => {
      const id = key.slice("group:".length);
      const below = subtreeGroupIds(state, id);
      return state.groups
        .filter((group) => group.id !== id)
        .map((group) => ({
          id: group.id,
          name: group.name,
          disabled: below.has(group.id),
          note: below.has(group.id) ? t("group.insideMoved") : undefined,
        }));
    },
    [state, t],
  );

  /** Group targets for the move dialog of a PROJECT: map-level groups only. */
  const projectMoveTargets = useCallback(
    (): Array<{ id: string; name: string; disabled?: boolean; note?: string }> =>
      state.groups
        .filter((group) => scopeOfGroup(state, group.id) === null)
        .map((group) => ({ id: group.id, name: group.name })),
    [state],
  );

  /** Group targets for the move dialog of a CHAT: groups scoped to its project. */
  const chatGroupTargets = useCallback(
    (projectKeyOrNull: string | null): Array<{ id: string; name: string }> => {
      const scope = projectKeyOrNull ?? MAP_UNASSIGNED_KEY;
      return state.groups
        .filter((group) => scopeOfGroup(state, group.id) === scope)
        .map((group) => ({ id: group.id, name: group.name }));
    },
    [state],
  );

  /** Move a project into a map-level group (or back to the top level). */
  const moveProject = useCallback(
    (projectKeyValue: string, groupId: string | null) => {
      setMoveRequest(null);
      const project = tree.projects.find((item) => projectKey(item) === projectKeyValue);
      update((current) => moveProjectToGroup(current, projectKeyValue, groupId));
      const targetName = groupId ? (groupById(state, groupId)?.name ?? "") : t("root");
      if (project) {
        toast(t("toast.projectGrouped", { name: project.name, target: targetName }), {
          position: "bottom-center",
        });
      }
    },
    [state, tree.projects, t, update],
  );

  const dialogs = useMemo<ReactNode>(
    () => (
      <>
        <GroupFolderDialog
          request={folderPrompt}
          onSave={(folder) => {
            if (folderPrompt) saveFolder(folderPrompt.key, folder);
          }}
          onClose={() => setFolderPrompt(null)}
        />
        <GroupMoveDialog
          request={moveRequest}
          groups={
            moveRequest
              ? moveRequest.kind === "project"
                ? projectMoveTargets()
                : groupMoveTargets(moveRequest.key)
              : []
          }
          onPick={(groupId) => {
            if (!moveRequest) return;
            if (moveRequest.kind === "project") moveProject(moveRequest.key, groupId);
            else moveTo(moveRequest.key, groupId);
          }}
          onClose={() => setMoveRequest(null)}
        />
      </>
    ),
    [
      folderPrompt,
      moveRequest,
      groupMoveTargets,
      moveTo,
      moveProject,
      projectMoveTargets,
      saveFolder,
    ],
  );

  /** Starred group (T-244): the menu says "Lepas bintang" and the card shows a star. */
  const pinned = useCallback(
    (key: string) =>
      key.startsWith("group:") && Boolean(groupById(state, key.slice("group:".length))?.pinned),
    [state],
  );

  return {
    state,
    apply,
    groupAction,
    pinned,
    rename,
    createAt,
    createIn,
    remove,
    discard,
    moveTo,
    saveFolder,
    claimChats,
    moveProject,
    addChat,
    chatGroupTargets,
    dialogs,
  };
}

/**
 * "Atur folder…" (T-174): a plain path input. The folder is Fungu display data, so
 * unlike the project editor there is no upstream folder registration here — new
 * chats inside the group simply start in this folder (legacy K-20).
 */
function GroupFolderDialog({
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
      <DialogContent className="fungu-dialog" data-testid="project-map-group-folder">
        <div className="fungu-dialog-surface">
          <DialogHeader>
            <DialogTitle>{t("group.folderTitle", { name: request?.name ?? "" })}</DialogTitle>
            <DialogDescription>{t("group.folderHint")}</DialogDescription>
          </DialogHeader>
          {nativePicker ? (
            <div
              className="fungu-rename w-full"
              data-testid="project-map-group-folder-current"
              title={text || undefined}
              style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {text || t("group.folderEmpty")}
            </div>
          ) : (
            <input
              className="fungu-rename w-full"
              data-no-drag="true"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              placeholder={t("group.folderPlaceholder")}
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
                {t("group.folderClear")}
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
                {t("group.folderPick")}
              </button>
            ) : (
              <button
                type="button"
                className="fungu-btn fungu-btn-primary"
                onClick={() => onSave(text.trim() || null)}
              >
                {t("group.folderSave")}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Pindahkan grup/proyek…": pick another group, or leave it at the top level.
 * Moving a group into its own subtree is refused by the store and disabled here;
 * a project can only live in map-level groups (projects never nest under
 * projects, K-79).
 */
function GroupMoveDialog({
  request,
  groups,
  onPick,
  onClose,
}: {
  request: { kind: "group" | "project"; key: string; name: string } | null;
  groups: ReadonlyArray<{ id: string; name: string; disabled?: boolean; note?: string }>;
  onPick(groupId: string | null): void;
  onClose(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);

  return (
    <Dialog open={Boolean(request)} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="fungu-dialog" data-testid="project-map-group-move">
        <div className="fungu-dialog-surface">
          <DialogHeader>
            <DialogTitle>{t("group.moveTitle", { name: request?.name ?? "" })}</DialogTitle>
            <DialogDescription>{t("group.moveHint")}</DialogDescription>
          </DialogHeader>
          <div
            className="fungu-move-list"
            role="listbox"
            aria-label={t("group.moveTitle", { name: request?.name ?? "" })}
          >
            <button
              type="button"
              role="option"
              className="fungu-move-target"
              onClick={() => onPick(null)}
            >
              <span>{t("group.moveRoot")}</span>
            </button>
            {groups.map((group) => (
              <button
                key={group.id}
                type="button"
                role="option"
                disabled={group.disabled}
                className="fungu-move-target"
                onClick={() => onPick(group.id)}
              >
                <span className="truncate">{group.name}</span>
                {group.note ? <small>{group.note}</small> : null}
              </button>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
