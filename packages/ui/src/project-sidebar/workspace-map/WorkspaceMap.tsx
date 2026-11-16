import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useTabStore } from "@/store/TabStoreProvider.js";
import type { ProjectSidebarProps } from "@/project-sidebar/contract.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import {
  applyFilters,
  countStatuses,
  mapProjectsFromTree,
  type MapCardSize,
  type MapNode,
  type MapTask,
} from "./model.js";
import {
  branchTrail,
  buildMapForest,
  forestChats,
  forestDrawnChats,
  groupKey,
  layoutMap,
} from "./map-forest.js";
import { searchChatsFromTree, type MapSearchHit } from "./map-search.js";
import { dotGridStyle } from "./gesture.js";
import {
  offsetToPoint,
  toggledPaletteOpen,
  type MapPoint,
} from "./map-interactions.js";
import { roundOffset } from "./drag.js";
import {
  applyStore,
  clearAllOffsets,
  clearOffset,
  hasAnyOffset,
  readLayoutStore,
  setOffset,
  writeLayoutStore,
  type LayoutStore,
} from "./layout-store.js";
import { CanvasButton, LegendItem } from "./WorkspaceNodes.js";
import { MapWorld } from "./MapWorld.js";
import { WorkspaceToolbar } from "./WorkspaceToolbar.js";
import { useTaskDrafts } from "./useTaskDrafts.js";
import { useTaskTokens } from "./useTaskTokens.js";
import { useMapProjectDialogs } from "./useMapProjectDialogs.js";
import { useCanvasCamera } from "./useCanvasCamera.js";
import { useMapKeyboard } from "./useMapKeyboard.js";
import { useViewSlot } from "./useViewSlot.js";
import { useMapPointer } from "./useMapPointer.js";
import { useMapDoubleClick } from "./useMapDoubleClick.js";
import { useMapNodeActions } from "./useMapNodeActions.js";
import { useMapGroups } from "./useMapGroups.js";
import { useMapReveal } from "./useMapReveal.js";
import { foldKeys, persistExpanded, readExpanded } from "./expanded-store.js";
import { MapNodeMenu } from "./MapNodeMenu.js";
import { MapSelectionBar } from "./MapSelectionBar.js";
import { MapChatsPanel } from "./MapChatsPanel.js";
import { MapChatsColumn } from "./MapChatsColumn.js";
import { MapEmptyState } from "./MapEmptyState.js";
import { MapDeleteDialog } from "./MapDeleteDialog.js";
import { MapMoveDialog } from "./MapMoveDialog.js";
import { MapPalette } from "./MapPalette.js";
import { MapQuotaChip } from "./MapQuotaChip.js";
import { useMapEmpty } from "./useMapEmpty.js";
import { useMapPanelSnapshot } from "./useMapPanelSnapshot.js";
import { selectionPinState } from "./node-actions.js";
import "./map-theme.css";

/**
 * Peta Proyek (K-72, T-179) with the legacy canvas engine ported in (T-173, K-74).
 *
 * The main view of the window is a canvas of projects and chats, flowing from the
 * root on the left to the project cards and their chats on the right. Data comes
 * from the upstream `useProjectDirectory()` tree; the only state the map owns is
 * display state, kept in Fungu storage:
 * - camera (per view) in `fungu:project-map:view` (see `camera.ts`);
 * - node offsets and card sizes in `fungu:project-map:layout` (see `layout-store.ts`);
 * - expanded projects in `fungu:project-map:expanded`.
 *
 * Interaction follows the legacy canvas (K-09): a single click selects a card and opens
 * a chat (unless its title was clicked), a double click creates a chat inside a project,
 * starts the inline rename on a chat title or opens the "new project" dialog on empty
 * canvas at the pointer (T-194); the chevron folds a project. The background drags, the
 * wheel pans and Ctrl/pinch zooms under the pointer, and gestures never go through the
 * 0.4 s tween. The map unmounts while a chat is open, so none of this may live only in
 * React state.
 *
 * Managing the nodes (T-184) is a separate hook (`useMapNodeActions`): rename, pin,
 * move, archive (undoable) and delete (confirmed) all go through upstream services,
 * and the "Semua chat" panel lists what the canvas folds away or hides.
 *
 * Navigating (T-185): the bar carries the breadcrumb, search, the "needs me" count,
 * the plan quota, "Tampilan" and settings; a project's branch becomes the root of its
 * own camera view through the card menu or breadcrumb, and Ctrl+K toggles the map
 * palette (projects, chats, conversation content) — a second press closes it (T-194).
 */

const BUTTON_ZOOM_STEP = 1.2;

export interface WorkspaceMapProps {
  /** Workspace whose active chat gets highlighted. */
  workspacePath: string;
  workspaceIdentity?: string;
  /** Open a chat from the map; switching the main view stays the caller's job. */
  onOpenTask(
    workspacePath: string,
    taskId: string,
    workspaceIdentity?: string,
  ): void;
  /**
   * Shell's create-chat handler. The card menu's "Tambah chat" uses it, exactly like
   * the upstream project row does (T-181 plumbing, first used by T-184).
   */
  onCreateTask?: ProjectSidebarProps["onCreateTask"];
  /** Desktop only: the creation dialog may offer device management (T-181). */
  allowDeviceManagement?: boolean;
  /**
   * Upstream Command Center (files + commands). The map palette owns Ctrl+K and hands
   * over to it from its last row (T-185).
   */
  onOpenCommandCenter?: () => void;
}

export const WorkspaceMap = memo(function WorkspaceMap({
  workspacePath,
  workspaceIdentity,
  onOpenTask,
  onCreateTask,
  allowDeviceManagement,
  onOpenCommandCenter,
}: WorkspaceMapProps) {
  const { intl } = useZCodeIntl();
  const { tree, availability, loading, error } = useProjectDirectory();
  const t = useCallback(
    (id: string, values?: Record<string, string | number>) =>
      intl.formatMessage({ id: `map.${id}` }, values),
    [intl],
  );

  const projects = useMemo(
    () => mapProjectsFromTree(tree, availability),
    [tree, availability],
  );
  const { openCreate, openEdit, dialogs, placement, clearPlacement } =
    useMapProjectDialogs({
      workspacePath,
      workspaceIdentity,
      onCreateTask,
      allowDeviceManagement,
    });
  // Filters, entered project and selection live in the session store so they survive
  // the map unmounting while a chat is open (T-191).
  const [filters, setFilters] = useViewSlot("filters");
  const drafts = useTaskDrafts();
  const [expanded, setExpanded] = useState<Set<string>>(readExpanded);
  const [layoutStore, setLayoutStore] = useState<LayoutStore>(readLayoutStore);
  const [selectedKeys, setSelectedKeys] = useViewSlot("selectedKeys");
  /** Project key of the "entered" view; null = the whole map (T-185). */
  const [viewProjectKey, setViewProjectKey] = useViewSlot("viewProjectKey");
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Zoom follows the active workspace's task, so the map opens where the user is.
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  const activeTaskId = useZCodeSessionStore(
    (state) => state.workspaces[workspaceKey]?.activeTaskId ?? null,
  );

  /**
   * "Enter branch" (T-185/T-174): the card — project or group — becomes the root of
   * its own camera view. Expanding it first means the content is on screen
   * immediately, instead of a folded card the user has to open again.
   */
  const enterProject = useCallback((key: string) => {
    setViewProjectKey(key);
    setSelectedKeys(new Set());
    setExpanded((current) => {
      if (current.has(key)) return current;
      const next = new Set(current).add(key);
      persistExpanded(next);
      return next;
    });
  }, []);
  const goRoot = useCallback(() => {
    setViewProjectKey(null);
    setSelectedKeys(new Set());
  }, []);

  // Synthetic groups (T-174): Fungu display data, wired to the shared rename field
  // and the panel through late-bound refs (the hooks cannot import each other).
  const startRenameRef = useRef<((key: string) => void) | null>(null);
  const expandBranchRef = useRef<((keys: readonly string[]) => void) | null>(
    null,
  );
  const panelOpenerRef = useRef<((key: string) => void) | null>(null);
  const groups = useMapGroups({
    startRenameRef,
    expandBranchRef,
    enterBranch: enterProject,
    openGroupPanel: (key) => panelOpenerRef.current?.(key),
    onCreateTask,
  });

  const visibleProjects = useMemo(
    () => applyFilters(projects, filters),
    [projects, filters],
  );
  /** The display forest: filtered projects organised by the Fungu groups (T-174). */
  const forest = useMemo(
    () => buildMapForest(visibleProjects, projects, groups.state),
    [visibleProjects, projects, groups.state],
  );
  /** The entered branch (project or group) or null for the whole map. */
  const viewBranch = viewProjectKey
    ? (forest.byKey.get(viewProjectKey) ?? null)
    : null;
  const layoutRoots = useMemo(
    () => (viewBranch ? [viewBranch] : forest.roots),
    [viewBranch, forest],
  );
  const viewTrail = useMemo(
    () =>
      viewProjectKey
        ? branchTrail(
            forest.byKey,
            forest.parentByKey,
            viewProjectKey,
            (branch) =>
              branch.card.kind === "project"
                ? branch.card.project.unassigned
                  ? t("unassigned")
                  : branch.card.project.name
                : branch.card.group.name,
          )
        : [],
    [viewProjectKey, forest, t],
  );

  /** Owning project of every drawn chat; group-nested chats need it for the folder chip. */
  const projectByKey = useMemo(
    () => new Map(visibleProjects.map((project) => [project.key, project])),
    [visibleProjects],
  );
  /** Every chat known to the tree, archived included: the palette's local index. */
  const searchChats = useMemo(
    () => searchChatsFromTree(tree, projects),
    [tree, projects],
  );

  /**
   * Tokens are asked for the chats the map draws, read before the layout so a chip
   * that arrives later can still widen its card's title row (T-192).
   */
  const drawnTasks = useMemo(
    () => forestDrawnChats(layoutRoots),
    [layoutRoots],
  );
  const taskTokens = useTaskTokens(drawnTasks);

  /** Explicit card sizes from the layout store; a side the user never set stays automatic. */
  const cardSizes = useMemo(() => {
    const sizes = new Map<string, MapCardSize>();
    for (const [key, entry] of Object.entries(layoutStore)) {
      if (entry.w === undefined && entry.h === undefined) continue;
      sizes.set(key, { w: entry.w, h: entry.h });
    }
    return sizes;
  }, [layoutStore]);

  /** Automatic layout (forest order + Fungu sizes), then the stored offsets. */
  const layout = useMemo(
    () =>
      layoutMap(layoutRoots, expanded, cardSizes, {
        // Inside the entered branch the card itself is the left anchor: no root card.
        root: viewBranch === null,
        tokens: taskTokens,
        drafts,
        projects: projectByKey,
      }),
    [
      layoutRoots,
      expanded,
      cardSizes,
      viewBranch,
      taskTokens,
      drafts,
      projectByKey,
    ],
  );
  const baseNodeByKey = useMemo(
    () => new Map(layout.nodes.map((node) => [node.key, node])),
    [layout],
  );
  const displayLayout = useMemo(
    () => applyStore(layout, layoutStore),
    [layout, layoutStore],
  );
  const displayNodeByKey = useMemo(
    () => new Map(displayLayout.nodes.map((node) => [node.key, node])),
    [displayLayout],
  );

  const {
    camera,
    viewport,
    canvasRef,
    cameraRef,
    animate,
    setDirect,
    fit,
    zoomBy,
    skipNextFit,
  } = useCanvasCamera(layout, viewProjectKey);

  // Node offsets and sizes are display state, so they are written as they change.
  useEffect(() => {
    writeLayoutStore(layoutStore);
  }, [layoutStore]);

  const updateLayoutStore = useCallback(
    (updater: (store: LayoutStore) => LayoutStore) => {
      setLayoutStore((current) => updater(current));
    },
    [],
  );

  const toggleProject = useCallback((key: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      persistExpanded(next);
      return next;
    });
  }, []);

  /** Multi-select "Lipat" (T-194, legacy T-090): collapse the selected project cards. */
  const foldProjects = useCallback((keys: readonly string[]) => {
    setExpanded((current) => {
      const next = foldKeys(current, keys);
      persistExpanded(next);
      return next;
    });
  }, []);

  // A project born from a double click on the background lands on the clicked point
  // (legacy T-073): wait for the new key, then give its card that offset.
  useEffect(() => {
    if (!placement) return;
    const fresh = projects.find((project) => !placement.known.has(project.key));
    const node = fresh ? baseNodeByKey.get(fresh.key) : undefined;
    if (fresh && node) {
      const offset = roundOffset(offsetToPoint(node, placement.point));
      updateLayoutStore((store) => setOffset(store, fresh.key, offset));
      clearPlacement();
      return;
    }
    // The project may be filtered out of the visible layout; do not keep the request
    // around forever.
    const timer = window.setTimeout(clearPlacement, 4000);
    return () => window.clearTimeout(timer);
  }, [placement, projects, baseNodeByKey, updateLayoutStore, clearPlacement]);

  const openTask = useCallback(
    (task: MapTask) => {
      onOpenTask(task.workspacePath, task.id, task.workspaceIdentity);
    },
    [onOpenTask],
  );

  // A branch deleted (or filtered out of the directory) while it is the current view
  // sends the map back to the overview instead of leaving a blank canvas.
  useEffect(() => {
    if (viewProjectKey && !viewBranch && !loading) setViewProjectKey(null);
  }, [viewProjectKey, viewBranch, loading, setViewProjectKey]);

  /** Settings lives in an upstream tab; the map does not own a settings panel. */
  const openSettingsTab = useTabStore((state) => state.openSettingsTab);
  const openSettings = useCallback(() => {
    openSettingsTab();
  }, [openSettingsTab]);

  const openSearchHit = useCallback(
    (hit: MapSearchHit) => {
      if (hit.kind === "project") {
        enterProject(hit.id);
        return;
      }
      if (hit.workspacePath)
        onOpenTask(hit.workspacePath, hit.id, hit.workspaceIdentity);
    },
    [enterProject, onOpenTask],
  );

  // Management (T-184): rename, pin, move, archive with undo, delete with confirm,
  // copy, "Tambah chat", plus the chat list panel. All upstream, no Fungu tables.
  const knownGroupKeys = useMemo(
    () => new Set(groups.state.groups.map((group) => groupKey(group.id))),
    [groups.state.groups],
  );
  const {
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
    pickMoveTarget,
    closeMove,
    deletePrompt,
    cancelDelete,
    confirmDelete,
    archiveInstead,
  } = useMapNodeActions({
    openEditProject: openEdit,
    resetPosition: (key: string) =>
      updateLayoutStore((store) => clearOffset(store, key)),
    hasOffset: (key: string) => {
      const entry = layoutStore[key];
      return Boolean(
        entry &&
        (entry.dx !== undefined ||
          entry.dy !== undefined ||
          entry.w !== undefined ||
          entry.h !== undefined),
      );
    },
    enterProject,
    foldProjects,
    onCreateTask,
    groupOps: {
      action: groups.groupAction,
      rename: groups.rename,
      scoped: groups.scoped,
    },
    chatClaimOf: (taskId) => groups.state.chatGroup[taskId] ?? null,
    groupKeys: knownGroupKeys,
  });
  // Late bindings: the hooks above need each other's callbacks (see useMapGroups).
  startRenameRef.current = startRename;
  panelOpenerRef.current = (key: string) => openPanel(key, "active");

  const { preview, panning, handlers } = useMapPointer({
    cameraRef,
    layoutStore,
    baseNodeByKey,
    displayNodeByKey,
    setDirect,
    updateLayoutStore,
    skipNextFit,
    setSelectedKeys,
    openTask,
    openMenu,
  });

  /** Double click (T-194): chat on a project, rename on a chat title, dialog on empty. */
  const createChatAt = useCallback(
    (key: string) => runCardAction("add-chat", key),
    [runCardAction],
  );
  const createProjectAt = useCallback(
    (point: MapPoint, screen: { x: number; y: number }) =>
      openCreate(point, screen),
    [openCreate],
  );
  const handleDoubleClick = useMapDoubleClick({
    cameraRef,
    canCreateChat: Boolean(onCreateTask),
    onCreateChat: createChatAt,
    onRenameChat: startRename,
    onCreateProject: createProjectAt,
    onToggleGroup: toggleProject,
  });

  /** Boxes for the wires: the previewed card follows the pointer while dragging. */
  const wireBoxes = useMemo(() => {
    const previewNode = preview ? displayNodeByKey.get(preview.key) : undefined;
    if (!preview || !previewNode) return displayNodeByKey;
    const boxes = new Map(displayNodeByKey);
    boxes.set(preview.key, { ...previewNode, ...preview.box });
    return boxes;
  }, [displayNodeByKey, preview]);

  const totals = useMemo(() => {
    const chats = viewBranch
      ? forestChats([viewBranch])
      : forestChats(forest.roots);
    const projectCount = viewBranch
      ? 1
      : forest.roots.reduce(
          (sum, branch) => sum + (branch.card.kind === "project" ? 1 : 0),
          0,
        );
    return {
      projects: projectCount,
      tasks: chats.length,
      counts: countStatuses(chats),
    };
  }, [viewBranch, forest]);

  const clearSelection = useCallback(
    () => setSelectedKeys(new Set()),
    [setSelectedKeys],
  );
  const archiveKeys = useCallback(
    (keys: string[]) => runSelectionAction("archive", keys, clearSelection),
    [runSelectionAction, clearSelection],
  );
  const togglePalette = useCallback(
    () => setPaletteOpen((open) => toggledPaletteOpen(open)),
    [],
  );
  useMapKeyboard({
    menuOpen: Boolean(menu),
    panelOpen: Boolean(panel),
    renamingKey,
    selectedKeys,
    displayNodeByKey,
    togglePalette,
    closeMenu,
    closePanel,
    cancelRename,
    clearSelection,
    archive: archiveKeys,
    startRename,
    openEdit,
    deleteGroup: (key: string) => void groups.remove(key),
  });

  /** Reset every drag offset, keep the sizes, then fit again with the tween (T-066). */
  const resetPositions = useCallback(() => {
    updateLayoutStore((store) => clearAllOffsets(store));
    fit();
  }, [updateLayoutStore, fit]);

  // Reveal the active chat: expand the branch chain that holds it (project and any
  // nested groups, T-174), then pan the card into view.
  const expandKeys = useCallback((keys: readonly string[]) => {
    setExpanded((current) => {
      const next = new Set(current);
      let changed = false;
      for (const key of keys) {
        if (!next.has(key)) {
          next.add(key);
          changed = true;
        }
      }
      if (!changed) return current;
      persistExpanded(next);
      return next;
    });
  }, []);
  expandBranchRef.current = expandKeys;
  useMapReveal({
    activeTaskId,
    layoutRoots,
    displayLayout,
    viewport,
    cameraRef,
    animate,
    expandKeys,
  });

  const meta = t("meta", {
    projects: totals.projects,
    tasks: totals.tasks,
    attention: totals.counts.attention ?? 0,
  });
  const attentionCount = totals.counts.attention ?? 0;
  const canReset = hasAnyOffset(layoutStore);

  /** Selected cards that are still drawn; the root and `+N` cannot be acted on. */
  const selectedCards = useMemo(
    () =>
      [...selectedKeys]
        .map((key) => displayNodeByKey.get(key))
        .filter((node): node is MapNode =>
          Boolean(
            node &&
            (node.kind === "project" ||
              node.kind === "task" ||
              node.kind === "group"),
          ),
        ),
    [selectedKeys, displayNodeByKey],
  );
  /** Chats among the selection: pin/move/archive/delete only apply to those. */
  const selectedTasks = useMemo(
    () => selectedCards.filter((node) => Boolean(node.task)),
    [selectedCards],
  );
  const multiSelected = selectedCards.length >= 2;
  const selectedBoxes = selectedCards.map((node) => ({
    x: node.x,
    y: node.y,
    w: node.w,
    h: node.h,
  }));
  // Panel content (project or group subtree) + the closing slide presence (T-195).
  const { panelOpen, panelPresence, panelSnapshot } = useMapPanelSnapshot({
    panel,
    panelRows,
    forest,
    projects,
    t,
  });

  /** Empty-canvas card: which one and what the button does (T-195, T-174). */
  const { emptyView, runEmptyAction } = useMapEmpty({
    entered: viewBranch !== null,
    projectCount: projects.length,
    visibleCount: visibleProjects.length,
    filters,
    setFilters,
    openCreate,
  });

  return (
    <div
      className="fungu-map flex h-full min-h-0 flex-col"
      data-testid="project-map"
      aria-label={t("title")}
    >
      <WorkspaceToolbar
        title={t("title")}
        meta={meta}
        filters={filters}
        attentionCount={attentionCount}
        viewTrail={viewTrail}
        quota={
          <MapQuotaChip
            workspacePath={workspacePath}
            workspaceIdentity={workspaceIdentity}
            onOpenSettings={openSettings}
          />
        }
        canReset={canReset}
        onGoRoot={goRoot}
        onGoTrail={enterProject}
        onOpenSearch={() => setPaletteOpen(true)}
        onResetPositions={resetPositions}
        onChange={setFilters}
      />

      <div className="fungu-map-body">
        <div
          ref={canvasRef}
          className={cn(
            "fungu-canvas group relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden",
            (panning || preview) && "fungu-panning",
          )}
          data-testid="project-map-canvas"
          data-dragging={preview ? "true" : undefined}
          style={dotGridStyle(camera)}
          {...handlers}
          onDoubleClick={handleDoubleClick}
        >
          <MapWorld
            camera={camera}
            viewport={viewport}
            width={layout.width}
            height={layout.height}
            edges={layout.edges}
            nodes={displayLayout.nodes}
            boxes={wireBoxes}
            preview={preview}
            selectedKeys={selectedKeys}
            expanded={expanded}
            drafts={drafts}
            tokens={taskTokens}
            activeTaskId={activeTaskId}
            renamingKey={renamingKey}
            showDone={filters.showDone}
            canCreateChat={Boolean(onCreateTask)}
            counts={totals}
            visibleProjects={visibleProjects}
            actions={{
              toggle: toggleProject,
              doneChip: (key) => openPanel(key, "done"),
              menu: (key, kind, x, y) => openMenu({ key, kind, x, y }),
              addChat: (key) => runCardAction("add-chat", key),
              enter: (key) => runCardAction("enter-project", key),
              openFolded: openPanel,
              open: openTask,
              archive: (key) => runCardAction("archive", key),
              delete: (key) => runCardAction("delete", key),
              rename: (key, title) => {
                void commitRename(key, title);
              },
              renameCancel: cancelRename,
            }}
          />

          {multiSelected && !preview ? (
            <MapSelectionBar
              camera={camera}
              boxes={selectedBoxes}
              countLabel={t("selectionCount", { count: selectedCards.length })}
              pinState={selectionPinState(
                selectedTasks.map((node) => node.task?.pinned ?? false),
              )}
              hasTasks={selectedTasks.length > 0}
              hasProjects={selectedCards.some(
                (node) => node.kind === "project",
              )}
              labels={{
                fold: t("selectionFold"),
                pin: t("selectionPin"),
                move: t("selectionMove"),
                archive: t("selectionArchive"),
                delete: t("selectionDelete"),
                clear: t("selectionClear"),
              }}
              onAction={(action) =>
                runSelectionAction(
                  action,
                  selectedCards.map((node) => node.key),
                  () => setSelectedKeys(new Set()),
                )
              }
            />
          ) : null}

          {emptyView && !loading && !error ? (
            <MapEmptyState view={emptyView} onAction={runEmptyAction} />
          ) : null}
          {!layout.nodes.length && !loading && error ? (
            <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
              <p className="fungu-empty">{error}</p>
            </div>
          ) : null}
          {loading && !layout.nodes.length ? (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <LoaderCircle className="fungu-faint size-4 animate-spin" />
            </div>
          ) : null}
          {error && layout.nodes.length ? (
            <p
              role="alert"
              className="fungu-map-error absolute inset-x-3 bottom-10 px-2 py-1 text-ui-xs"
            >
              {error}
            </p>
          ) : null}

          {viewBranch ? (
            <button
              type="button"
              className="fungu-back-map"
              data-testid="project-map-back"
              data-no-drag="true"
              onClick={goRoot}
            >
              <ArrowLeft className="size-3.5" />
              {t("backToMap")}
            </button>
          ) : null}

          <div className="fungu-controls" data-no-drag="true">
            <CanvasButton
              label={t("zoomIn")}
              onClick={() => zoomBy(BUTTON_ZOOM_STEP)}
            >
              +
            </CanvasButton>
            <CanvasButton label={t("fit")} onClick={fit}>
              ⛶
            </CanvasButton>
            <CanvasButton
              label={t("zoomOut")}
              onClick={() => zoomBy(1 / BUTTON_ZOOM_STEP)}
            >
              −
            </CanvasButton>
            <CanvasButton
              label={t("resetPositions")}
              disabled={!canReset}
              onClick={resetPositions}
            >
              ⭯
            </CanvasButton>
          </div>
          <div className="fungu-legend" aria-hidden="true">
            <LegendItem status="attention" label={t("status.attention")} />
            <LegendItem status="failed" label={t("status.failed")} />
            <LegendItem status="running" label={t("status.running")} />
            <LegendItem status="waiting" label={t("status.waiting")} />
            <LegendItem status="done" label={t("status.done")} />
          </div>
        </div>

        <MapChatsColumn
          mounted={panelPresence.mounted}
          expanded={panelPresence.expanded}
          hidden={!panelOpen}
        >
          {panelSnapshot ? (
            <MapChatsPanel
              key={panelSnapshot.key}
              title={panelSnapshot.title}
              path={panelSnapshot.path}
              rows={panelSnapshot.rows}
              initialTab={panelSnapshot.tab}
              busyId={busyKey}
              onOpen={(row) =>
                onOpenTask(row.workspacePath, row.id, row.workspaceIdentity)
              }
              onTabChange={setPanelTab}
              onClose={closePanel}
              onRestore={(row) => void restoreTask(row.id)}
            />
          ) : null}
        </MapChatsColumn>
      </div>

      {menu ? (
        <MapNodeMenu
          x={menu.x}
          y={menu.y}
          title={t("cardMenu", {
            name:
              displayNodeByKey.get(menu.key)?.task?.title ??
              displayNodeByKey.get(menu.key)?.project?.name ??
              "",
          })}
          items={menuItems}
          onSelect={runMenuAction}
          onClose={closeMenu}
        />
      ) : null}

      <MapDeleteDialog
        count={deletePrompt?.count ?? 0}
        onCancel={cancelDelete}
        onArchive={archiveInstead}
        onDelete={confirmDelete}
      />

      <MapMoveDialog
        open={Boolean(move)}
        count={move?.keys.length ?? 1}
        sourceHostId={move?.hostId ?? "local"}
        currentKey={move?.currentKey ?? null}
        currentGroupId={move?.currentGroupId ?? null}
        projects={moveTargets}
        groups={
          move?.kind === "task"
            ? groups.chatGroupTargets(move.currentKey)
            : undefined
        }
        busy={false}
        onPick={(project) => {
          if (move) void pickMoveTarget(move.keys, project);
        }}
        onPickGroup={(groupId) => {
          if (!move) return;
          // A group target only changes where the chat is drawn (K-79).
          groups.claimChats(
            move.keys.map((key) => key.slice("task:".length)),
            groupId,
          );
          closeMove();
        }}
        onClose={closeMove}
      />

      {/* Group dialogs (folder, group move) live beside the upstream project dialogs. */}
      {groups.dialogs}

      <MapPalette
        open={paletteOpen}
        projects={projects}
        chats={searchChats}
        onClose={() => setPaletteOpen(false)}
        onEnterProject={enterProject}
        onOpenChat={openSearchHit}
        {...(onOpenCommandCenter ? { onOpenCommandCenter } : {})}
      />

      {/* Upstream project dialogs live above the canvas so Radix owns the focus trap. */}
      {dialogs}
    </div>
  );
});
