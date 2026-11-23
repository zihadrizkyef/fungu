import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "@/components/ui/toast.js";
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
import { taskActivityAt, taskStatusOf, type MapChatRow } from "./model.js";
import { useMapAutoArchive } from "./useMapAutoArchive.js";
import { useMapDeleteActions } from "./useMapDeleteActions.js";
import { useMapNodeMove } from "./useMapNodeMove.js";
import {
  mapMenuEntries,
  taskForAgentText,
  taskIdText,
  validMapName,
  type MapMenuAction,
  type MapSelectionAction,
} from "./node-actions.js";
import { menuIcon, menuLabel } from "./card-parts.js";
import { hideMapTasks, revealMapTasks, showMapToast } from "./MapToast.js";
import { archiveToastMessage, type ArchiveBranch, type ArchiveScope } from "./map-toast.js";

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
export type MapCardAction = "add-chat" | "enter-project" | "edit-project" | "archive" | "delete";

export interface MapMenuTarget {
  key: string;
  kind: "node" | "task" | "root";
  /** Screen coordinates of the click that opened the menu. */
  x: number;
  y: number;
}

export interface MapPanelTarget {
  key: string;
  tab: "active" | "done" | "archived";
}

interface MapNodeActionsOptions {
  /** Open the upstream project editor (T-181); the map does not own project editing. */
  openEditProject(key: string): void;
  /** "Atur folder…": the map's own dialog writes `saveProject({ roots })` (T-268). */
  openFolderDialog(key: string): void;
  /** Open the upstream project creation dialog (T-238, the canvas menu's entry). */
  onCreateProject?: () => void;
  /** Open a branch so a new child is visible (the fold state is the map's own). */
  expandBranch(keys: readonly string[]): void;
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
  /**
   * Chat keys an archive of these card keys covers: projects expand to every chat
   * in their branch (T-242 R4, `archiveScope`), and a single card is kept
   * so the toast can name it (T-246). Without it only chat keys archive.
   */
  chatKeysOf?(keys: readonly string[]): ArchiveScope;
}

export function useMapNodeActions({
  openEditProject,
  openFolderDialog,
  onCreateProject,
  expandBranch,
  resetPosition,
  hasOffset,
  enterProject,
  foldProjects,
  onCreateTask,
  chatKeysOf,
}: MapNodeActionsOptions) {
  const { tree, refresh, loading, error, service: projectService } = useProjectDirectory();
  const { zcodeTaskService: taskService, windowControllerService: controller } =
    useBaseWorkspaceServices();
  const removeTaskState = useZCodeSessionStore((state) => state.removeTaskState);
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

  /** Upstream task of a card key, both archived and visible so the panel can act. */
  const taskByKey = useMemo(() => {
    const map = new Map<string, ProjectTask>();
    for (const task of tree.tasks) map.set(`task:${task.taskId}`, task);
    return map;
  }, [tree.tasks]);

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

  /** "Urungkan" restores chats by hand, so the auto archive skips them afterwards
   *  (T-196); its setter comes from `useMapAutoArchive`, created later, via a ref. */
  const skipAutoArchiveRef = useRef<(keys: readonly string[]) => void>(() => {});

  /** Archive with undo (legacy `ToastUrungkan`); cards leave at once, toast names them (T-246). */
  const archiveTasks = useCallback(
    async (
      keys: readonly string[],
      options?: { auto?: boolean; branch?: ArchiveBranch | undefined },
    ) => {
      const tasks = tasksOf(keys);
      if (!tasks.length) {
        // Del on a node without chats: say so instead of staying silent (R4).
        if (!options?.auto) toast(t("toast.nothingToArchive"), { position: "bottom-center" });
        return;
      }
      const ids = tasks.map((task) => task.taskId);
      hideMapTasks(ids);
      try {
        for (const task of tasks) {
          await mutate(task, { kind: "archive", archived: true });
          removeTaskState(task.workspacePath, task.taskId, task.workspaceIdentity);
        }
        await refreshTree();
      } catch (error) {
        fail("toast.archiveFailed", error, { keys });
        return;
      } finally {
        revealMapTasks(ids);
      }
      const message = archiveToastMessage({
        count: tasks.length,
        auto: options?.auto,
        branch: options?.branch,
        chatTitle: tasks.length === 1 ? tasks[0]!.title : undefined,
        labels: { unassigned: t("unassigned"), untitled: t("untitled") },
      });
      showMapToast(t(message.id, message.values), () => {
        void (async () => {
          try {
            for (const task of tasks) await mutate(task, { kind: "archive", archived: false });
            skipAutoArchiveRef.current(keys);
            await refreshTree();
          } catch (error) {
            fail("toast.restoreFailed", error, { keys });
          }
        })();
      });
    },
    [tasksOf, mutate, refreshTree, fail, t],
  );
  /** Archive cards: projects take the chats of their branch along (R4). */
  const archiveCards = useCallback(
    (keys: readonly string[]) => {
      const scope = chatKeysOf ? chatKeysOf(keys) : { keys: [...keys] };
      return archiveTasks(scope.keys, { branch: scope.branch });
    },
    [chatKeysOf, archiveTasks],
  );

  /** Every chat the automatic archive sees (T-196), archived and pinned ones too. */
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

  /**
   * Ask first: the map's own dialog also offers "Arsipkan saja" (T-195). A project
   * card is a folder, so its prompt covers the chats inside it as well (T-260); a
   * plain chat selection stays chat-only. The flow itself lives in
   * `useMapDeleteActions` to keep this hook under the 800-line gate.
   */
  const { deletePrompt, deleteTasks, cancelDelete, confirmDelete, archiveInstead } =
    useMapDeleteActions({
      projects: tree.projects,
      tasks: tree.tasks,
      tasksOf,
      mutate,
      removeTaskState,
      projectService,
      refreshTree,
      archiveTasks,
      fail,
      t,
    });
  /** "Pindahkan ke…" for chats and nodes (T-268), split into its own hook. */
  const { move, moveTargets, openMove, closeMove, pickMoveTarget, pickMoveRoot } = useMapNodeMove({
    projects: tree.projects,
    projectService,
    tasksOf,
    refreshTree,
    fail,
    t,
  });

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
  const startRename = useCallback((key: string) => {
    setRenamingKey(key);
  }, []);
  const cancelRename = useCallback(() => {
    setRenamingKey(null);
  }, []);

  /** Inline rename: trim, reject empty, then persist through the upstream services. */
  const commitRename = useCallback(
    async (key: string, text: string) => {
      const name = validMapName(text);
      if (name === null) {
        toast(t("toast.invalidName"), { variant: "warning", position: "bottom-center" });
        return;
      }
      setRenamingKey(null);
      // Project cards rename inline through the upstream project record (T-242 R4);
      // upstream keeps names unique per host by adding a "(2)" suffix itself.
      const project = tree.projects.find((item) => projectKey(item) === key);
      if (project) {
        if (!projectService || project.name === name) return;
        try {
          await projectService.saveProject({ id: project.id, hostId: project.hostId, name });
          await refreshTree();
        } catch (error) {
          fail("toast.projectRenameFailed", error, { key });
        }
        return;
      }
      const task = taskByKey.get(key);
      if (!task || task.title === name) return;
      try {
        await mutate(task, { kind: "rename", title: name });
        await refreshTree();
      } catch (error) {
        fail("toast.renameFailed", error, { key });
      }
    },
    [taskByKey, tree.projects, projectService, mutate, refreshTree, fail, t],
  );

  /**
   * "Tambah subnode di sini" and the canvas double click (T-268): one `projects` row
   * through `saveProject({ parentId })` (K-97 model 1–2), then the inline rename, so
   * the name is typed right away like the legacy "node baru". `place` runs before the
   * refresh, so a card born from a canvas click lands under the pointer (K-91).
   */
  const createNode = useCallback(
    async (parentKey: string | null, place?: (key: string) => void) => {
      if (!projectService) return;
      const parent = parentKey
        ? tree.projects.find((item) => !item.deleted && projectKey(item) === parentKey)
        : undefined;
      try {
        const saved = await projectService.saveProject({
          parentId: parent?.id ?? null,
          ...(parent ? { hostId: parent.hostId } : {}),
          defaultName: t("newNodeName"),
        });
        const key = projectKey(saved);
        place?.(key);
        if (parent) expandBranch([parentKey ?? key]);
        await refreshTree();
        startRename(key);
      } catch (error) {
        fail("toast.createFailed", error, { parentKey });
      }
    },
    [projectService, tree.projects, t, expandBranch, refreshTree, startRename, fail],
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
        case "edit-project":
          openEditProject(key);
          return;
        case "archive":
          void archiveTasks([key]);
          return;
        case "delete":
          deleteTasks([key]);
          return;
      }
    },
    [addChat, enterProject, openEditProject, archiveTasks, deleteTasks],
  );

  const runMenuAction = useCallback(
    (action: MapMenuAction) => {
      const target = menu;
      setMenu(null);
      if (!target) return;
      if (target.kind === "root") {
        // The canvas menu (right click on the background, T-257). "Node baru" is
        // resolved by the canvas wrapper, which knows where the click landed (K-91).
        if (action === "new-project") onCreateProject?.();
        return;
      }
      const task = taskByKey.get(target.key);
      switch (action) {
        case "enter-project":
          if (target.kind === "node") enterProject(target.key);
          return;
        case "add-chat":
          addChat(target.key);
          return;
        case "add-node":
          // The canvas menu passes the parent; a node menu adds a subnode here.
          if (target.kind === "node") void createNode(target.key);
          return;
        case "new-project":
          onCreateProject?.();
          return;
        case "set-folder":
          openFolderDialog(target.key);
          return;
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
          if (task) {
            openMove({
              kind: "chat",
              keys: [target.key],
              hostId: task.hostId,
              currentKey: task.projectId
                ? projectKey({ id: task.projectId, hostId: task.hostId })
                : null,
            });
            return;
          }
          {
            const project = tree.projects.find(
              (item) => !item.deleted && projectKey(item) === target.key,
            );
            if (!project) return;
            openMove({
              kind: "node",
              key: target.key,
              nodeId: project.id,
              name: project.name,
              hostId: project.hostId,
              currentKey: project.parentId
                ? projectKey({ id: project.parentId, hostId: project.hostId })
                : null,
            });
          }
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
      addChat,
      createNode,
      onCreateProject,
      openFolderDialog,
      openEditProject,
      enterProject,
      startRename,
      setPinned,
      setProjectPinned,
      openMove,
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
        // Project keys mean something to folding; chats keep their own menu.
        const foldable = keys.filter((key) =>
          tree.projects.some((project) => projectKey(project) === key),
        );
        if (foldable.length) foldProjects(foldable);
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
        // Projects archive their chats, like the legacy node archive (R4).
        void archiveCards(keys);
        clearSelection();
        return;
      }
      if (action === "delete") {
        deleteTasks(keys);
        clearSelection();
        return;
      }
      const first = taskByKey.get(keys[0]!);
      openMove({
        kind: "chat",
        keys: [...keys],
        hostId: first?.hostId ?? "local",
        currentKey:
          first?.projectId && first
            ? projectKey({ id: first.projectId, hostId: first.hostId })
            : null,
      });
    },
    [
      taskByKey,
      setPinned,
      archiveTasks,
      deleteTasks,
      tree.projects,
      foldProjects,
      archiveCards,
      openMove,
    ],
  );

  const menuItems = useMemo<MapMenuItem[]>(() => {
    if (!menu) return [];
    const task = taskByKey.get(menu.key);
    const project = tree.projects.find((item) => !item.deleted && projectKey(item) === menu.key);
    const pinned = task?.pinned ?? project?.pinned ?? false;
    return mapMenuEntries(menu.kind, {
      unassigned: menu.key === "unassigned",
      canCreateChat: Boolean(onCreateTask),
      canManageNode: Boolean(projectService),
      pinned,
      canReset: hasOffset(menu.key),
      canEnterProject: menu.kind === "node",
      hasOwnFolder: Boolean(project?.roots.length),
    }).map((entry) => ({
      id: entry.id,
      label: menuLabel(entry.id, t, pinned, menu.kind),
      icon: menuIcon(entry.id),
      disabled: Boolean(entry.disabled),
      separatorBefore: entry.separatorBefore,
      ...(entry.id === "rename" ? { shortcut: "F2" } : {}),
      ...(entry.id === "archive" ? { shortcut: "Del" } : {}),
      ...(entry.id === "delete" ? { danger: true } : {}),
    }));
  }, [menu, taskByKey, tree.projects, projectService, onCreateTask, hasOffset, t]);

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
    createNode,
    runSelectionAction,
    move,
    moveTargets,
    pickMoveTarget,
    pickMoveRoot,
    closeMove,
    /** Pending delete confirmation; a positive count means the dialog is open (T-195). */
    deletePrompt,
    cancelDelete,
    confirmDelete,
    archiveInstead,
  };
}
