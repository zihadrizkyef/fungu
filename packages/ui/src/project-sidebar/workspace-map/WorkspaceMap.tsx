import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useTabStore } from "@/store/TabStoreProvider.js";
import type { ProjectSidebarProps } from "@/project-sidebar/contract.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import {
  MAP_CHAT_LIMIT,
  MAP_PAD,
  applyFilters,
  countStatuses,
  layoutMap,
  mapProjectsFromTree,
  type MapCardSize,
  type MapNode,
  type MapTask,
} from "./model.js";
import { searchChatsFromTree, type MapSearchHit } from "./map-search.js";
import { dotGridStyle } from "./gesture.js";
import { offsetToPoint, toggledPaletteOpen, type MapPoint } from "./map-interactions.js";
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
import {
  CanvasButton,
  LegendItem,
  MapWires,
  MoreNode,
  ProjectNode,
  RootNode,
  TaskNode,
} from "./WorkspaceNodes.js";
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
import { collapsedKeys, foldKeys, persistExpanded, readExpanded } from "./expanded-store.js";
import { MapNodeMenu } from "./MapNodeMenu.js";
import { MapSelectionBar } from "./MapSelectionBar.js";
import { MapChatsPanel } from "./MapChatsPanel.js";
import { MapMoveDialog } from "./MapMoveDialog.js";
import { MapPalette } from "./MapPalette.js";
import { MapQuotaChip } from "./MapQuotaChip.js";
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
  onOpenTask(workspacePath: string, taskId: string, workspaceIdentity?: string): void;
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

  const projects = useMemo(() => mapProjectsFromTree(tree, availability), [tree, availability]);
  const { openCreate, openEdit, dialogs, placement, clearPlacement } = useMapProjectDialogs({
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

  const viewProject = useMemo(
    () => projects.find((project) => project.key === viewProjectKey) ?? null,
    [projects, viewProjectKey],
  );
  const scopedProjects = useMemo(
    () => (viewProject ? [viewProject] : projects),
    [projects, viewProject],
  );
  const visibleProjects = useMemo(
    () => applyFilters(scopedProjects, filters),
    [scopedProjects, filters],
  );
  /** Every chat known to the tree, archived included: the palette's local index. */
  const searchChats = useMemo(() => searchChatsFromTree(tree, projects), [tree, projects]);

  /**
   * Tokens are asked for the chats the map draws, read before the layout so a chip
   * that arrives later can still widen its card's title row (T-192).
   */
  const drawnTasks = useMemo(
    () => visibleProjects.flatMap((project) => project.tasks.slice(0, MAP_CHAT_LIMIT)),
    [visibleProjects],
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

  /** Automatic layout (upstream order + Fungu sizes), then the stored offsets. */
  const layout = useMemo(
    () =>
      layoutMap(visibleProjects, collapsedKeys(visibleProjects, expanded), cardSizes, {
        // Inside a project the card itself is the left anchor: no root card.
        root: viewProject === null,
        tokens: taskTokens,
        drafts,
      }),
    [visibleProjects, expanded, cardSizes, viewProject, taskTokens, drafts],
  );
  const baseNodeByKey = useMemo(
    () => new Map(layout.nodes.map((node) => [node.key, node])),
    [layout],
  );
  const displayLayout = useMemo(() => applyStore(layout, layoutStore), [layout, layoutStore]);
  const displayNodeByKey = useMemo(
    () => new Map(displayLayout.nodes.map((node) => [node.key, node])),
    [displayLayout],
  );

  const { camera, viewport, canvasRef, cameraRef, animate, setDirect, fit, zoomBy, skipNextFit } =
    useCanvasCamera(layout, viewProjectKey);

  // Node offsets and sizes are display state, so they are written as they change.
  useEffect(() => {
    writeLayoutStore(layoutStore);
  }, [layoutStore]);

  const updateLayoutStore = useCallback((updater: (store: LayoutStore) => LayoutStore) => {
    setLayoutStore((current) => updater(current));
  }, []);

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

  /**
   * "Enter project" (T-185): the branch becomes the root of its own camera view.
   * Expanding it first means the chats are on screen immediately, instead of an
   * empty card the user has to open again.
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

  // A project deleted (or filtered out of the directory) while it is the current view
  // sends the map back to the overview instead of leaving a blank canvas.
  useEffect(() => {
    if (viewProjectKey && !viewProject && !loading) setViewProjectKey(null);
  }, [viewProjectKey, viewProject, loading, setViewProjectKey]);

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
      if (hit.workspacePath) onOpenTask(hit.workspacePath, hit.id, hit.workspaceIdentity);
    },
    [enterProject, onOpenTask],
  );

  // Management (T-184): rename, pin, move, archive with undo, delete with confirm,
  // copy, "Tambah chat", plus the chat list panel. All upstream, no Fungu tables.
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
  } = useMapNodeActions({
    openEditProject: openEdit,
    resetPosition: (key: string) => updateLayoutStore((store) => clearOffset(store, key)),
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
  });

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
  const createProjectAt = useCallback((point: MapPoint) => openCreate(point), [openCreate]);
  const handleDoubleClick = useMapDoubleClick({
    cameraRef,
    canCreateChat: Boolean(onCreateTask),
    onCreateChat: createChatAt,
    onRenameChat: startRename,
    onCreateProject: createProjectAt,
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
    const tasks = scopedProjects.flatMap((project) => project.tasks);
    return { projects: scopedProjects.length, tasks: tasks.length, counts: countStatuses(tasks) };
  }, [scopedProjects]);

  const clearSelection = useCallback(() => setSelectedKeys(new Set()), [setSelectedKeys]);
  const archiveKeys = useCallback(
    (keys: string[]) => runSelectionAction("archive", keys, clearSelection),
    [runSelectionAction, clearSelection],
  );
  const togglePalette = useCallback(() => setPaletteOpen((open) => toggledPaletteOpen(open)), []);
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
  });

  /** Reset every drag offset, keep the sizes, then fit again with the tween (T-066). */
  const resetPositions = useCallback(() => {
    updateLayoutStore((store) => clearAllOffsets(store));
    fit();
  }, [updateLayoutStore, fit]);

  // Reveal the active chat: expand its project first, then pan it into view. The
  // layout dependency matters — a collapsed project has no task node to reveal yet.
  // The very first run only expands the branch: the map opens at the top instead of
  // jumping to one chat.
  const pendingReveal = useRef<string | null>(null);
  const initialRevealDone = useRef(false);
  useEffect(() => {
    pendingReveal.current = activeTaskId ?? null;
  }, [activeTaskId]);

  useEffect(() => {
    const taskId = pendingReveal.current;
    if (!taskId || !viewport.w || !viewport.h) return;
    const firstRun = !initialRevealDone.current;
    initialRevealDone.current = true;
    const node = displayLayout.nodes.find((item) => item.task?.id === taskId);
    if (!node) {
      const owner = projects.find((project) => project.tasks.some((task) => task.id === taskId));
      if (owner) {
        setExpanded((current) => {
          if (current.has(owner.key)) return current;
          const next = new Set(current).add(owner.key);
          persistExpanded(next);
          return next;
        });
      }
      return;
    }
    pendingReveal.current = null;
    if (firstRun) return;
    const current = cameraRef.current;
    const left = current.x + node.x * current.k;
    const top = current.y + node.y * current.k;
    const right = left + node.w * current.k;
    const bottom = top + node.h * current.k;
    if (left >= 0 && top >= 0 && right <= viewport.w && bottom <= viewport.h) return;
    const minX = Math.min(MAP_PAD, viewport.w - displayLayout.width * current.k - MAP_PAD);
    const minY = Math.min(MAP_PAD, viewport.h - displayLayout.height * current.k - MAP_PAD);
    animate({
      ...current,
      x: Math.min(MAP_PAD, Math.max(minX, viewport.w / 3 - node.x * current.k)),
      y: Math.min(MAP_PAD, Math.max(minY, viewport.h / 3 - node.y * current.k)),
    });
  }, [expanded, displayLayout, projects, viewport.h, viewport.w, animate, cameraRef]);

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
          Boolean(node && (node.kind === "project" || node.kind === "task")),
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
  const panelProject = panel
    ? (projects.find((project) => project.key === panel.key) ?? null)
    : null;
  const panelTitle = t("panel.title", {
    name: panelProject?.unassigned ? t("unassigned") : panelProject?.name || t("unassigned"),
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
        viewProject={viewProject}
        quota={
          <MapQuotaChip
            workspacePath={workspacePath}
            workspaceIdentity={workspaceIdentity}
            onOpenSettings={openSettings}
          />
        }
        canReset={canReset}
        onGoRoot={goRoot}
        onOpenSearch={() => setPaletteOpen(true)}
        onOpenSettings={openSettings}
        onResetPositions={resetPositions}
        onCreateProject={() => openCreate()}
        onChange={setFilters}
      />

      <div
        ref={canvasRef}
        className={cn(
          "fungu-canvas group relative min-h-0 flex-1 touch-none overflow-hidden",
          (panning || preview) && "fungu-panning",
        )}
        data-testid="project-map-canvas"
        data-dragging={preview ? "true" : undefined}
        style={dotGridStyle(camera)}
        {...handlers}
        onDoubleClick={handleDoubleClick}
      >
        <div
          data-map-world="true"
          className="absolute left-0 top-0 origin-top-left will-change-transform"
          style={{
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.k})`,
            width: layout.width,
            height: layout.height,
          }}
        >
          <MapWires edges={layout.edges} boxes={wireBoxes} />
          {displayLayout.nodes.map((node) => {
            const box = preview?.key === node.key ? preview.box : node;
            const selected = selectedKeys.has(node.key);
            return node.kind === "root" ? (
              <RootNode
                key={node.key}
                nodeKey={node.key}
                x={box.x}
                y={box.y}
                w={box.w}
                h={box.h}
                title={t("root")}
                summary={t("rootSummary", { projects: totals.projects, tasks: totals.tasks })}
                selected={selected}
              />
            ) : node.kind === "project" && node.project ? (
              <ProjectNode
                key={node.key}
                nodeKey={node.key}
                project={node.project}
                draftCount={node.project.tasks.filter((task) => drafts.has(task.id)).length}
                canCreateChat={Boolean(onCreateTask)}
                x={box.x}
                y={box.y}
                w={box.w}
                h={box.h}
                expanded={expanded.has(node.key)}
                selected={selected}
                showDone={filters.showDone}
                toggleLabel={t("toggleProject", {
                  name: node.project.unassigned ? t("unassigned") : node.project.name,
                })}
                menuLabel={t("cardMenu", {
                  name: node.project.unassigned ? t("unassigned") : node.project.name,
                })}
                onToggle={() => toggleProject(node.key)}
                onDoneChip={() => openPanel(node.key, "done")}
                onMenu={(x, y) => openMenu({ key: node.key, kind: "project", x, y })}
                onAddChat={() => runCardAction("add-chat", node.key)}
                onEnter={() => runCardAction("enter-project", node.key)}
              />
            ) : node.kind === "more" ? (
              <MoreNode
                key={node.key}
                nodeKey={node.key}
                x={box.x}
                y={box.y}
                w={box.w}
                h={box.h}
                count={node.more ?? 0}
                hint={t("moreHint")}
                openLabel={t("moreOpen")}
                onOpen={() => {
                  // The folded chats are the ones past the card cap; tasks are sorted with
                  // finished ones last, so open the tab that actually holds them.
                  const key = node.key.slice("more:".length);
                  const project = visibleProjects.find((item) => item.key === key);
                  const hidden = project?.tasks.slice(MAP_CHAT_LIMIT) ?? [];
                  openPanel(
                    key,
                    hidden.length > 0 && hidden.every((task) => task.status === "done")
                      ? "done"
                      : "active",
                  );
                }}
              />
            ) : node.task ? (
              <TaskNode
                key={node.key}
                nodeKey={node.key}
                task={node.task}
                project={node.project ?? null}
                draftAt={drafts.get(node.task.id) ?? null}
                tokens={taskTokens.get(node.task.id) ?? node.task.goalTokens}
                x={box.x}
                y={box.y}
                w={box.w}
                h={box.h}
                active={activeTaskId === node.task.id}
                selected={selected}
                renaming={renamingKey === node.key}
                menuLabel={t("cardMenu", { name: node.task.title })}
                onOpen={openTask}
                onMenu={(x, y) => openMenu({ key: node.key, kind: "task", x, y })}
                onArchive={() => runCardAction("archive", node.key)}
                onDelete={() => runCardAction("delete", node.key)}
                onRename={(title) => void commitRename(node.key, title)}
                onRenameCancel={cancelRename}
              />
            ) : null;
          })}
        </div>

        {multiSelected && !preview ? (
          <MapSelectionBar
            camera={camera}
            boxes={selectedBoxes}
            countLabel={t("selectionCount", { count: selectedCards.length })}
            pinState={selectionPinState(selectedTasks.map((node) => node.task?.pinned ?? false))}
            hasTasks={selectedTasks.length > 0}
            hasProjects={selectedCards.some((node) => node.kind === "project")}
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

        {panel ? (
          <MapChatsPanel
            key={panel.key}
            title={panelTitle}
            path={panelProject?.primaryPath}
            rows={panelRows}
            initialTab={panel.tab}
            busyId={busyKey}
            onOpen={(row) => onOpenTask(row.workspacePath, row.id, row.workspaceIdentity)}
            onTabChange={setPanelTab}
            onClose={closePanel}
            onRestore={(row) => void restoreTask(row.id)}
          />
        ) : null}

        {!layout.nodes.length && !loading ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
            <p className="fungu-empty">
              {error ? error : filters.attentionOnly ? t("empty.attention") : t("empty")}
            </p>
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

        <div className="fungu-controls" data-no-drag="true">
          <CanvasButton label={t("zoomIn")} onClick={() => zoomBy(BUTTON_ZOOM_STEP)}>
            +
          </CanvasButton>
          <CanvasButton label={t("fit")} onClick={fit}>
            ⛶
          </CanvasButton>
          <CanvasButton label={t("zoomOut")} onClick={() => zoomBy(1 / BUTTON_ZOOM_STEP)}>
            −
          </CanvasButton>
          <CanvasButton label={t("resetPositions")} disabled={!canReset} onClick={resetPositions}>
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

      <MapMoveDialog
        open={Boolean(move)}
        count={move?.keys.length ?? 1}
        sourceHostId={move?.hostId ?? "local"}
        currentKey={move?.currentKey ?? null}
        projects={moveTargets}
        busy={false}
        onPick={(project) => {
          if (move) void pickMoveTarget(move.keys, project);
        }}
        onClose={closeMove}
      />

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
