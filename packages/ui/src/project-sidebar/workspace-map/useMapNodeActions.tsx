import { useCallback, useMemo, useRef, useState } from "react";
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
export type MapCardAction = "add-chat" | "enter-project" | "archive" | "delete";

export interface MapMenuTarget {
  key: string;
  kind: "project" | "task" | "group" | "root";
  /** Screen coordinates of the click that opened the menu. */
  x: number;
  y: number;
}

export interface MapPanelTarget {
  key: string;
  tab: "active" | "done" | "archived";
}

export interface MapMoveRequest {
  kind: "task" | "group";
  keys: string[];
  hostId: string;
  /** Project key of the first chat, so the picker can mark "sekarang di sini". */
  currentKey: string | null;
  /** Group the chat (or group) currently sits in, if any (T-174). */
  currentGroupId?: string | null;
}

/** Group-side handlers, owned by `useMapGroups` (T-174) and bound late. */
export interface MapGroupOps {
  /** Menu dispatch for group and root cards. */
  action(action: MapMenuAction, key: string): void;
  /** Inline rename of a group card (`group:<id>` keys). */
  rename(key: string, name: string): void;
  /** True when the group is scoped, so "Tambah chat" applies. */
  scoped(key: string): boolean;
  /** Drop a just-created group whose rename was cancelled (T-242 R5). */
  discard(key: string): void;
  /** Starred group (T-244): the menu entry toggles "Bintangi"/"Lepas bintang". */
  pinned?(key: string): boolean;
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
  /** Synthetic group handlers (T-174); group and root menu kinds go there. */
  groupOps: MapGroupOps;
  /** Current claim of a chat (`group:<id>` or null), for the move dialog. */
  chatClaimOf?(taskId: string): string | null;
  /** Keys of the known groups, so multi-select fold can include them. */
  groupKeys?: ReadonlySet<string>;
  /**
   * Chat keys an archive of these card keys covers: projects and groups expand to
   * every chat in their branch (T-242 R4, `archiveScope`), and a single card is kept
   * so the toast can name it (T-246). Without it only chat keys archive.
   */
  chatKeysOf?(keys: readonly string[]): ArchiveScope;
}

export function useMapNodeActions({
  openEditProject,
  resetPosition,
  hasOffset,
  enterProject,
  foldProjects,
  onCreateTask,
  groupOps,
  chatClaimOf,
  groupKeys,
  chatKeysOf,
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

  /** Archive with undo (legacy `ToastUrungkan`); cards leave at once, toast names them (T-246). */
  const archiveTasks = useCallback(
    async (
      keys: readonly string[],
      options?: { auto?: boolean; branch?: ArchiveBranch | undefined },
    ) => {
      const tasks = tasksOf(keys);
      if (!tasks.length) {
        // Del on a project or group without chats: say so instead of staying silent (R4).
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
  /** Archive cards: projects and groups take the chats of their branch along (R4). */
  const archiveCards = useCallback(
    (keys: readonly string[]) => {
      const scope = chatKeysOf ? chatKeysOf(keys) : { keys: [...keys] };
      return archiveTasks(scope.keys, { branch: scope.branch });
    },
    [chatKeysOf, archiveTasks],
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
      // A group key routes to the Fungu store (folder inheritance, T-174).
      if (key.startsWith("group:")) {
        groupOps.action("add-chat", key);
        return;
      }
      const project = tree.projects.find((item) => projectKey(item) === key);
      onCreateTask(
        project
          ? { projectId: project.id, taskGroupId: null, hostId: project.hostId }
          : { projectId: null, taskGroupId: null },
      );
    },
    [tree.projects, onCreateTask, groupOps],
  );

  const openMenu = useCallback((target: MapMenuTarget) => setMenu(target), []);
  const closeMenu = useCallback(() => setMenu(null), []);
  /**
   * Key of a card created a moment ago and still waiting for its first name. Esc (or
   * an empty name) on that rename removes the card again, like legacy `batalNama` for
   * a "node baru" (T-242 R5). Any other rename leaves it alone.
   */
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const startRename = useCallback((key: string, options?: { fresh?: boolean }) => {
    setFreshKey(options?.fresh ? key : null);
    setRenamingKey(key);
  }, []);
  const cancelRename = useCallback(() => {
    setFreshKey(null);
    setRenamingKey(null);
    if (freshKey) groupOps.discard(freshKey);
  }, [groupOps, freshKey]);

  /** Inline rename: trim, reject empty, then persist — upstream for chats, Fungu store for groups. */
  const commitRename = useCallback(
    async (key: string, text: string) => {
      const name = validMapName(text);
      if (name === null) {
        toast(t("toast.invalidName"), { variant: "warning", position: "bottom-center" });
        return;
      }
      setRenamingKey(null);
      setFreshKey(null);
      if (key.startsWith("group:")) {
        groupOps.rename(key, name);
        return;
      }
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
    [taskByKey, tree.projects, projectService, mutate, refreshTree, fail, t, groupOps],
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
      // Group and root cards are Fungu display data (T-174): their whole menu is
      // owned by `useMapGroups`, including rename (the field is shared).
      if (target.kind === "group" && action === "archive") {
        // Archiving a group archives the chats of its branch (T-244 B8, same as Del).
        void archiveCards([target.key]);
        return;
      }
      if (target.kind === "group" || target.kind === "root") {
        groupOps.action(action, target.key);
        return;
      }
      const task = taskByKey.get(target.key);
      switch (action) {
        case "enter-project":
          if (target.kind === "project") enterProject(target.key);
          return;
        case "add-chat":
          addChat(target.key);
          return;
        case "add-group":
          groupOps.action("add-group", target.key);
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
          // A project moves between Fungu groups (T-174); chats move upstream.
          if (!task) {
            groupOps.action("move-project", target.key);
            return;
          }
          setMove({
            kind: "task",
            keys: [target.key],
            hostId: task.hostId,
            currentKey: task.projectId
              ? projectKey({ id: task.projectId, hostId: task.hostId })
              : null,
            currentGroupId: chatClaimOf?.(task.taskId) ?? null,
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
      groupOps,
      chatClaimOf,
      archiveCards,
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
        // Project and group keys mean something to folding; chats keep their own menu.
        const foldable = keys.filter(
          (key) =>
            tree.projects.some((project) => projectKey(project) === key) ||
            groupKeys?.has(key) ||
            false,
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
        // Projects and groups archive their chats, like the legacy node archive (R4).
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
      setMove({
        kind: "task",
        keys: [...keys],
        hostId: first?.hostId ?? "local",
        currentKey:
          first?.projectId && first
            ? projectKey({ id: first.projectId, hostId: first.hostId })
            : null,
        currentGroupId: first ? (chatClaimOf?.(first.taskId) ?? null) : null,
      });
    },
    [
      taskByKey,
      setPinned,
      archiveTasks,
      deleteTasks,
      tree.projects,
      foldProjects,
      chatClaimOf,
      archiveCards,
    ],
  );

  const menuItems = useMemo<MapMenuItem[]>(() => {
    if (!menu) return [];
    const task = taskByKey.get(menu.key);
    const project = tree.projects.find((item) => projectKey(item) === menu.key);
    const pinned =
      menu.kind === "group"
        ? (groupOps.pinned?.(menu.key) ?? false)
        : (task?.pinned ?? project?.pinned ?? false);
    return mapMenuEntries(menu.kind, {
      unassigned: menu.key === "unassigned",
      canCreateChat: Boolean(onCreateTask),
      pinned,
      canReset: hasOffset(menu.key),
      canEnterProject: menu.kind === "project" || menu.kind === "group",
      groupScoped: menu.kind === "group" ? groupOps.scoped(menu.key) : undefined,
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
  }, [menu, taskByKey, tree.projects, onCreateTask, hasOffset, t, groupOps]);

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
    /** The rename names a card created a moment ago: its hint says "Esc batal" (T-246). */
    renamingFresh: freshKey !== null && freshKey === renamingKey,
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
