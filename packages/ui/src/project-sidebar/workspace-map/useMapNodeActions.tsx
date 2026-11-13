import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Archive,
  ClipboardCopy,
  Copy,
  FolderInput,
  FolderPlus,
  Maximize2,
  MessageSquarePlus,
  MessagesSquare,
  Pencil,
  RotateCcw,
  SquarePen,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "@/components/ui/toast.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { resolveRemoteWorkspaceSessionIdForTarget } from "@/hooks/useResolvedRemoteWorkspaceSessionId.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import { mutateProjectTask } from "@/project-sidebar/task-mutation.js";
import { projectKey } from "@/project-sidebar/view.js";
import { useRemoteWorkspaceSessionStore } from "@/store/remoteWorkspaceSessionStore.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import type { MapMenuItem } from "./MapNodeMenu.js";
import { useViewSlot } from "./useViewSlot.js";
import type { AutoArchiveCandidate } from "./auto-archive.js";
import { taskActivityAt, taskStatusOf, type MapChatRow, type MapProject } from "./model.js";
import { useMapAutoArchive } from "./useMapAutoArchive.js";
import {
  mapMenuEntries,
  taskForAgentText,
  taskIdText,
  validMapName,
  type MapMenuAction,
  type MapSelectionAction,
} from "./node-actions.js";

/**
 * Every management action of the map (T-184), wired to upstream services.
 *
 * The map owns no task facts: rename, pin, archive, delete and move all go through
 * `mutateProjectTask()` / `IProjectService.moveTask()` — the same paths the upstream
 * task list uses — and then `refresh()` re-reads the project tree. Archiving is
 * undoable through the toast action; deleting asks for confirmation first. Nothing
 * here writes a Fungu table or a SQLite row of its own.
 */

/** Actions the hover icons on a card can run (T-193). */
export type MapCardAction = "add-chat" | "enter-project" | "archive" | "delete";

export interface MapMenuTarget {
  key: string;
  kind: "project" | "task";
  /** Screen coordinates of the click that opened the menu. */
  x: number;
  y: number;
}

export interface MapPanelTarget {
  key: string;
  tab: "active" | "done" | "archived";
}

export interface MapMoveRequest {
  keys: string[];
  hostId: string;
  /** Project key of the first chat, so the picker can mark "sekarang di sini". */
  currentKey: string | null;
}

interface MapNodeActionsOptions {
  /** Open the upstream project editor (T-181); the map does not own project editing. */
  openEditProject(key: string): void;
  /** Clear one card's manual offset (T-173 layout store). */
  resetPosition(key: string): void;
  /** True when the card carries an offset or a size, so "Kembalikan posisi" can run. */
  hasOffset(key: string): boolean;
  /** "Masuk proyek": the map's own view switch (T-185). */
  enterProject(key: string): void;
  /** Fold the selected project cards (T-194, legacy "Lipat"). */
  foldProjects(keys: readonly string[]): void;
  /** Shell's create-chat handler; without it the menu entry is disabled. */
  onCreateTask?: (request?: {
    projectId?: string | null;
    taskGroupId?: string | null;
    hostId?: string;
  }) => void;
}

export function useMapNodeActions({
  openEditProject,
  resetPosition,
  hasOffset,
  enterProject,
  foldProjects,
  onCreateTask,
}: MapNodeActionsOptions) {
  const { tree, refresh, loading, error, service: projectService } = useProjectDirectory();
  const { zcodeTaskService: taskService, windowControllerService: controller } =
    useBaseWorkspaceServices();
  const removeTaskState = useZCodeSessionStore((state) => state.removeTaskState);
  const confirm = useConfirmDialog();
  const { intl } = useZCodeIntl();
  const t = useCallback(
    (id: string, values?: Record<string, string | number>) =>
      intl.formatMessage({ id: `map.${id}` }, values),
    [intl],
  );

  const [menu, setMenu] = useState<MapMenuTarget | null>(null);
  // Survives the map unmounting while a chat is open (T-191).
  const [panel, setPanel] = useViewSlot("panel");
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [move, setMove] = useState<MapMoveRequest | null>(null);
  /** Pending "Hapus selamanya" confirmation, with the legacy "Arsipkan saja" exit. */
  const [deletePrompt, setDeletePrompt] = useState<{ keys: string[]; count: number } | null>(null);

  /** Upstream task of a card key, both archived and visible so the panel can act. */
  const taskByKey = useMemo(() => {
    const map = new Map<string, ProjectTask>();
    for (const task of tree.tasks) map.set(`task:${task.taskId}`, task);
    return map;
  }, [tree.tasks]);

  /** Move targets: upstream projects, without the placeholder branch. */
  const moveTargets = useMemo<MapProject[]>(
    () =>
      tree.projects
        .filter((project) => !project.deleted)
        .map((project) => ({
          key: projectKey(project),
          id: project.id,
          hostId: project.hostId,
          name: project.name,
          pinned: project.pinned,
          online: true,
          totalChats: 0,
          doneCount: 0,
          tasks: [],
        }))
        .sort((left, right) => left.name.localeCompare(right.name)),
    [tree.projects],
  );

  const fail = useCallback(
    (id: string, error: unknown, context: Record<string, unknown>) => {
      logger.error("[project-map] node action failed", { ...context, error });
      toast(t(id), { variant: "warning", position: "bottom-center" });
    },
    [t],
  );

  /** Task address for the mutation helper, including the remote session when known. */
  const mutate = useCallback(
    (task: ProjectTask, mutation: Parameters<typeof mutateProjectTask>[2]) => {
      const remoteSessionId = resolveRemoteWorkspaceSessionIdForTarget({
        ...task,
        state: useRemoteWorkspaceSessionStore.getState(),
      });
      return mutateProjectTask(
        { service: taskService, controller },
        task,
        mutation,
        remoteSessionId,
      );
    },
    [taskService, controller],
  );

  const refreshTree = useCallback(async () => {
    try {
      await refresh();
    } catch (error) {
      logger.error("[project-map] refresh after node action failed", error);
    }
  }, [refresh]);

  const tasksOf = useCallback(
    (keys: readonly string[]) =>
      keys.map((key) => taskByKey.get(key)).filter((task): task is ProjectTask => Boolean(task)),
    [taskByKey],
  );

  const setPinned = useCallback(
    async (keys: readonly string[], pinned: boolean) => {
      const tasks = tasksOf(keys);
      if (!tasks.length) return;
      try {
        for (const task of tasks) await mutate(task, { kind: "pin", pinned });
        await refreshTree();
      } catch (error) {
        fail("toast.pinFailed", error, { pinned, keys });
      }
    },
    [tasksOf, mutate, refreshTree, fail],
  );

  const setProjectPinned = useCallback(
    async (key: string, pinned: boolean) => {
      const project = tree.projects.find((item) => projectKey(item) === key);
      if (!project || !projectService) return;
      try {
        await projectService.saveProject({ id: project.id, hostId: project.hostId, pinned });
        await refreshTree();
      } catch (error) {
        fail("toast.pinFailed", error, { key, pinned });
      }
    },
    [tree.projects, projectService, refreshTree, fail],
  );

  /**
   * "Urungkan" restores chats by hand, so the automatic archive must leave them alone
   * afterwards (T-196). The setter lives in `useMapAutoArchive`, which is created after
   * this callback, so the undo path reaches it through a ref.
   */
  const skipAutoArchiveRef = useRef<(keys: readonly string[]) => void>(() => {});

  /** Archive chats and offer the undo, like the legacy `ToastUrungkan` (T-090). */
  const archiveTasks = useCallback(
    async (keys: readonly string[], options?: { auto?: boolean }) => {
      const tasks = tasksOf(keys);
      if (!tasks.length) return;
      try {
        for (const task of tasks) {
          await mutate(task, { kind: "archive", archived: true });
          removeTaskState(task.workspacePath, task.taskId, task.workspaceIdentity);
        }
        await refreshTree();
      } catch (error) {
        fail("toast.archiveFailed", error, { keys });
        return;
      }
      // `variant: "info"` is required: only the notice variants render the action
      // button, and the default one would drop "Urungkan" entirely.
      const auto = options?.auto === true;
      toast(t(auto ? "toast.autoArchived" : "toast.archived", { count: tasks.length }), {
        position: "bottom-center",
        variant: "info",
        durationMs: 6000,
        actionLabel: t("toast.undo"),
        dedupeKey: "project-map-archive",
        onAction: () => {
          void (async () => {
            try {
              for (const task of tasks) await mutate(task, { kind: "archive", archived: false });
              skipAutoArchiveRef.current(keys);
              await refreshTree();
            } catch (error) {
              fail("toast.restoreFailed", error, { keys });
            }
          })();
        },
      });
    },
    [tasksOf, mutate, refreshTree, fail, t],
  );

  /**
   * Every chat as far as the automatic archive is concerned (T-196): archived and pinned
   * chats included, because the rule has to skip them.
   */
  const autoArchiveCandidates = useMemo<AutoArchiveCandidate[]>(
    () =>
      tree.tasks.map((task) => ({
        key: `task:${task.taskId}`,
        status: taskStatusOf(task),
        archived: Boolean(task.archived),
        pinned: Boolean(task.pinned),
        lastActivityAt: taskActivityAt(task),
      })),
    [tree.tasks],
  );

  const autoArchive = useMapAutoArchive({
    candidates: autoArchiveCandidates,
    ready: !loading && !error,
    archive: (keys) => {
      void archiveTasks(keys, { auto: true });
    },
  });
  skipAutoArchiveRef.current = autoArchive.skip;

  const restoreTask = useCallback(
    async (taskId: string) => {
      const task = taskByKey.get(`task:${taskId}`);
      if (!task) return;
      setBusyKey(`task:${taskId}`);
      try {
        await mutate(task, { kind: "archive", archived: false });
        // A restored chat must not be swept back into the archive on the next check (T-196).
        autoArchive.skip([`task:${taskId}`]);
        await refreshTree();
        toast(t("toast.restored"), { position: "bottom-center" });
      } catch (error) {
        fail("toast.restoreFailed", error, { taskId });
      } finally {
        setBusyKey(null);
      }
    },
    [taskByKey, mutate, refreshTree, fail, t, autoArchive],
  );

  const performDelete = useCallback(
    async (keys: readonly string[]) => {
      const tasks = tasksOf(keys);
      if (!tasks.length) return;
      try {
        for (const task of tasks) {
          await mutate(task, { kind: "delete" });
          removeTaskState(task.workspacePath, task.taskId, task.workspaceIdentity);
        }
        await refreshTree();
        toast(t("toast.deleted", { count: tasks.length }), { position: "bottom-center" });
      } catch (error) {
        fail("toast.deleteFailed", error, { keys });
      }
    },
    [tasksOf, mutate, refreshTree, fail, t],
  );

  /** Ask first: the map's own dialog also offers "Arsipkan saja" (T-195). */
  const deleteTasks = useCallback(
    (keys: readonly string[]) => {
      const tasks = tasksOf(keys);
      if (!tasks.length) return;
      setDeletePrompt({ keys: [...keys], count: tasks.length });
    },
    [tasksOf],
  );
  const cancelDelete = useCallback(() => setDeletePrompt(null), []);
  const confirmDelete = useCallback(() => {
    const request = deletePrompt;
    setDeletePrompt(null);
    if (request) void performDelete(request.keys);
  }, [deletePrompt, performDelete]);
  /** "Arsipkan saja": the safer path, with the same undo toast as the menu archive. */
  const archiveInstead = useCallback(() => {
    const request = deletePrompt;
    setDeletePrompt(null);
    if (request) void archiveTasks(request.keys);
  }, [deletePrompt, archiveTasks]);

  /** Move chats to another project; upstream asks for `addMissingRoot` when needed. */
  const moveTasks = useCallback(
    async (keys: readonly string[], target: MapProject) => {
      const tasks = tasksOf(keys);
      setMove(null);
      if (!tasks.length || !projectService) return;
      try {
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
      } catch (error) {
        fail("toast.moveFailed", error, { keys, target: target.key });
      }
    },
    [tasksOf, projectService, confirm, t, refreshTree, fail],
  );

  const copy = useCallback(
    async (text: string, message: string) => {
      try {
        await navigator.clipboard.writeText(text);
        toast(message, { position: "bottom-center" });
      } catch (error) {
        fail("toast.copyFailed", error, {});
      }
    },
    [fail],
  );

  const addChat = useCallback(
    (key: string) => {
      if (!onCreateTask) return;
      const project = tree.projects.find((item) => projectKey(item) === key);
      onCreateTask(
        project
          ? { projectId: project.id, taskGroupId: null, hostId: project.hostId }
          : { projectId: null, taskGroupId: null },
      );
    },
    [tree.projects, onCreateTask],
  );

  const openMenu = useCallback((target: MapMenuTarget) => setMenu(target), []);
  const closeMenu = useCallback(() => setMenu(null), []);
  const startRename = useCallback((key: string) => setRenamingKey(key), []);
  const cancelRename = useCallback(() => setRenamingKey(null), []);

  /** Inline rename: trim, reject empty, then persist through upstream `renameTask`. */
  const commitRename = useCallback(
    async (key: string, text: string) => {
      const name = validMapName(text);
      if (name === null) {
        toast(t("toast.invalidName"), { variant: "warning", position: "bottom-center" });
        return;
      }
      const task = taskByKey.get(key);
      setRenamingKey(null);
      if (!task || task.title === name) return;
      try {
        await mutate(task, { kind: "rename", title: name });
        await refreshTree();
      } catch (error) {
        fail("toast.renameFailed", error, { key });
      }
    },
    [taskByKey, mutate, refreshTree, fail, t],
  );

  const openPanel = useCallback((key: string, tab: MapPanelTarget["tab"] = "active") => {
    setPanel({ key, tab });
  }, []);
  const closePanel = useCallback(() => setPanel(null), []);
  const setPanelTab = useCallback((tab: MapPanelTarget["tab"]) => {
    setPanel((current) => (current ? { ...current, tab } : current));
  }, []);

  /** Hover icons on a card (T-193): the same actions as the menu, minus the menu. */
  const runCardAction = useCallback(
    (action: MapCardAction, key: string) => {
      switch (action) {
        case "add-chat":
          addChat(key);
          return;
        case "enter-project":
          enterProject(key);
          return;
        case "archive":
          void archiveTasks([key]);
          return;
        case "delete":
          deleteTasks([key]);
          return;
      }
    },
    [addChat, enterProject, archiveTasks, deleteTasks],
  );

  const runMenuAction = useCallback(
    (action: MapMenuAction) => {
      const target = menu;
      setMenu(null);
      if (!target) return;
      const task = taskByKey.get(target.key);
      switch (action) {
        case "enter-project":
          if (target.kind === "project") enterProject(target.key);
          return;
        case "add-chat":
          addChat(target.key);
          return;
        case "add-group":
          return; // Disabled until T-174; kept in the menu with a note.
        case "edit-project":
          openEditProject(target.key);
          return;
        case "rename":
          startRename(target.key);
          return;
        case "pin":
          if (task) {
            void setPinned([target.key], !task.pinned);
            return;
          }
          {
            const project = tree.projects.find((item) => projectKey(item) === target.key);
            if (project) void setProjectPinned(target.key, !project.pinned);
          }
          return;
        case "move": {
          if (!task) return;
          setMove({
            keys: [target.key],
            hostId: task.hostId,
            currentKey: task.projectId
              ? projectKey({ id: task.projectId, hostId: task.hostId })
              : null,
          });
          return;
        }
        case "reset-position":
          resetPosition(target.key);
          return;
        case "copy-id":
          if (task) void copy(taskIdText({ id: task.taskId }), t("toast.idCopied"));
          return;
        case "copy-for-agent":
          if (task)
            void copy(
              taskForAgentText({
                id: task.taskId,
                title: task.title,
                workspacePath: task.workspacePath,
              }),
              t("toast.agentCopied"),
            );
          return;
        case "archive":
          void archiveTasks([target.key]);
          return;
        case "delete":
          deleteTasks([target.key]);
          return;
        case "all-chats":
          openPanel(target.key);
          return;
      }
    },
    [
      menu,
      taskByKey,
      tree.projects,
      addChat,
      openEditProject,
      enterProject,
      startRename,
      setPinned,
      setProjectPinned,
      resetPosition,
      copy,
      t,
      archiveTasks,
      deleteTasks,
      openPanel,
    ],
  );

  /** Multi-select bar: pin, move, archive, delete, fold (projects), clear. */
  const runSelectionAction = useCallback(
    (action: MapSelectionAction, keys: readonly string[], clearSelection: () => void) => {
      if (action === "clear") {
        clearSelection();
        return;
      }
      if (!keys.length) return;
      if (action === "fold") {
        // Only project keys mean something to folding; chats keep their own menu.
        const projects = keys.filter((key) =>
          tree.projects.some((project) => projectKey(project) === key),
        );
        if (projects.length) foldProjects(projects);
        return;
      }
      if (action === "pin") {
        const states = keys
          .map((key) => taskByKey.get(key)?.pinned)
          .filter((pinned): pinned is boolean => typeof pinned === "boolean");
        const allPinned = states.length === keys.length && states.every(Boolean);
        void setPinned(keys, !allPinned);
        return;
      }
      if (action === "archive") {
        void archiveTasks(keys);
        clearSelection();
        return;
      }
      if (action === "delete") {
        deleteTasks(keys);
        clearSelection();
        return;
      }
      const first = taskByKey.get(keys[0]!);
      setMove({
        keys: [...keys],
        hostId: first?.hostId ?? "local",
        currentKey:
          first?.projectId && first
            ? projectKey({ id: first.projectId, hostId: first.hostId })
            : null,
      });
    },
    [taskByKey, setPinned, archiveTasks, deleteTasks, tree.projects, foldProjects],
  );

  const menuItems = useMemo<MapMenuItem[]>(() => {
    if (!menu) return [];
    const task = taskByKey.get(menu.key);
    const project = tree.projects.find((item) => projectKey(item) === menu.key);
    const pinned = task?.pinned ?? project?.pinned ?? false;
    return mapMenuEntries(menu.kind, {
      unassigned: menu.key === "unassigned",
      canCreateChat: Boolean(onCreateTask),
      pinned,
      canReset: hasOffset(menu.key),
      canEnterProject: menu.kind === "project",
    }).map((entry) => ({
      id: entry.id,
      label: menuLabel(entry.id, t, pinned),
      icon: menuIcon(entry.id),
      disabled: Boolean(entry.disabled),
      separatorBefore: entry.separatorBefore,
      ...(entry.disabled === "later" ? { note: t("menu.later") } : {}),
      ...(entry.id === "rename" ? { shortcut: "F2" } : {}),
      ...(entry.id === "archive" ? { shortcut: "Del" } : {}),
      ...(entry.id === "delete" ? { danger: true } : {}),
    }));
  }, [menu, taskByKey, tree.projects, onCreateTask, hasOffset, t]);

  const panelRows = useMemo<MapChatRow[]>(() => {
    if (!panel) return [];
    return tree.tasks
      .filter((task) =>
        task.projectId
          ? projectKey({ id: task.projectId, hostId: task.hostId }) === panel.key
          : panel.key === "unassigned",
      )
      .map((task) => ({
        id: task.taskId,
        title: task.title.trim() || t("untitled"),
        status: taskStatusOf(task),
        archived: Boolean(task.archived),
        updatedAt: task.updatedAt ?? 0,
        workspacePath: task.workspacePath,
        ...(task.workspaceIdentity ? { workspaceIdentity: task.workspaceIdentity } : {}),
      }));
  }, [panel, tree.tasks, t]);

  return {
    menu,
    menuItems,
    openMenu,
    closeMenu,
    runMenuAction,
    runCardAction,
    panel,
    panelRows,
    openPanel,
    closePanel,
    setPanelTab,
    restoreTask,
    busyKey,
    renamingKey,
    startRename,
    cancelRename,
    commitRename,
    runSelectionAction,
    move,
    moveTargets,
    pickMoveTarget: moveTasks,
    closeMove: useCallback(() => setMove(null), []),
    /** Pending delete confirmation; a positive count means the dialog is open (T-195). */
    deletePrompt,
    cancelDelete,
    confirmDelete,
    archiveInstead,
  };
}

function menuIcon(action: MapMenuAction): ReactNode {
  const className = "size-3.5";
  switch (action) {
    case "enter-project":
      return <Maximize2 className={className} />;
    case "add-chat":
      return <MessageSquarePlus className={className} />;
    case "add-group":
      return <FolderPlus className={className} />;
    case "edit-project":
      return <Pencil className={className} />;
    case "rename":
      return <SquarePen className={className} />;
    case "pin":
      return <Star className={className} />;
    case "move":
      return <FolderInput className={className} />;
    case "reset-position":
      return <RotateCcw className={className} />;
    case "copy-id":
      return <Copy className={className} />;
    case "copy-for-agent":
      return <ClipboardCopy className={className} />;
    case "archive":
      return <Archive className={className} />;
    case "delete":
      return <Trash2 className={className} />;
    case "all-chats":
      return <MessagesSquare className={className} />;
  }
}

function menuLabel(
  action: MapMenuAction,
  t: (id: string, values?: Record<string, string | number>) => string,
  pinned: boolean,
): string {
  switch (action) {
    case "enter-project":
      return t("menu.enter");
    case "add-chat":
      return t("menu.addChat");
    case "add-group":
      return t("menu.addGroup");
    case "edit-project":
      return t("editProject");
    case "rename":
      return t("menu.rename");
    case "pin":
      return pinned ? t("menu.unpin") : t("menu.pin");
    case "move":
      return t("menu.move");
    case "reset-position":
      return t("menu.resetPosition");
    case "copy-id":
      return t("menu.copyId");
    case "copy-for-agent":
      return t("menu.copyForAgent");
    case "archive":
      return t("menu.archive");
    case "delete":
      return t("menu.delete");
    case "all-chats":
      return t("menu.allChats");
  }
}
