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
  wirePath,
  type MapFilters,
  type MapProject,
  type MapTask,
} from "./model.js";
import { EMPTY_MAP_FILTERS } from "./map-filters.js";
import { searchChatsFromTree, type MapSearchHit } from "./map-search.js";
import { dotGridStyle } from "./gesture.js";
import {
  applyStore,
  clearAllOffsets,
  clearOffset,
  hasAnyOffset,
  readLayoutStore,
  writeLayoutStore,
  type LayoutStore,
} from "./layout-store.js";
import { MIN_CARD_WIDTH } from "./resize.js";
import {
  CanvasButton,
  LegendItem,
  MoreNode,
  ProjectNode,
  RootNode,
  TaskNode,
} from "./WorkspaceNodes.js";
import { WorkspaceToolbar } from "./WorkspaceToolbar.js";
import { useTaskDrafts } from "./useTaskDrafts.js";
import { useMapProjectDialogs } from "./useMapProjectDialogs.js";
import { useCanvasCamera } from "./useCanvasCamera.js";
import { defaultCardSize, useMapPointer } from "./useMapPointer.js";
import { useMapNodeActions } from "./useMapNodeActions.js";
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
 * Interaction follows the legacy canvas (K-09): a single click selects a card, a
 * double click opens a chat or folds a project, the background drags, the wheel pans
 * and Ctrl/pinch zooms under the pointer, and gestures never go through the 0.4 s
 * tween. The map unmounts while a chat is open, so none of this may live only in
 * React state.
 *
 * Managing the nodes (T-184) is a separate hook (`useMapNodeActions`): rename, pin,
 * move, archive (undoable) and delete (confirmed) all go through upstream services,
 * and the "Semua chat" panel lists what the canvas folds away or hides.
 *
 * Navigating (T-185): the bar carries the breadcrumb, search, the "needs me" count,
 * the plan quota, "Tampilan" and settings; double-clicking a project card (or its
 * menu) "enters" it, which turns that branch into the root of its own camera view;
 * Ctrl+K opens the map palette (projects, chats, conversation content).
 */

const BUTTON_ZOOM_STEP = 1.2;

/**
 * Expanded project keys, mirrored to localStorage.
 *
 * Stored as the expanded set (not the collapsed one) so a project that appears for the
 * first time starts collapsed: the map opens as an overview of every project instead of
 * one endless list of chats.
 */
const EXPANDED_STORAGE_KEY = "fungu:project-map:expanded";

function readExpanded(): Set<string> {
  try {
    const raw = window.localStorage.getItem(EXPANDED_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? new Set(parsed.filter((key) => typeof key === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function persistExpanded(expanded: ReadonlySet<string>): void {
  try {
    window.localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify([...expanded]));
  } catch {
    // ignore
  }
}

/** Projects are collapsed unless the user expanded them. */
function collapsedKeys(
  projects: readonly MapProject[],
  expanded: ReadonlySet<string>,
): Set<string> {
  return new Set(
    projects.filter((project) => !expanded.has(project.key)).map((project) => project.key),
  );
}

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
  const { openCreate, openEdit, dialogs } = useMapProjectDialogs({
    workspacePath,
    workspaceIdentity,
    onCreateTask,
    allowDeviceManagement,
  });
  const [filters, setFilters] = useState<MapFilters>(EMPTY_MAP_FILTERS);
  const drafts = useTaskDrafts();
  const [expanded, setExpanded] = useState<Set<string>>(readExpanded);
  const [layoutStore, setLayoutStore] = useState<LayoutStore>(readLayoutStore);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const selectedKey = selectedKeys.size === 1 ? [...selectedKeys][0]! : null;
  /** Project key of the "entered" view; null = the whole map (T-185). */
  const [viewProjectKey, setViewProjectKey] = useState<string | null>(null);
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

  /** Explicit card sizes from the layout store, clamped to the card minimums. */
  const cardSizes = useMemo(() => {
    const sizes = new Map<string, { w: number; h: number }>();
    for (const [key, entry] of Object.entries(layoutStore)) {
      if (entry.w === undefined && entry.h === undefined) continue;
      const fallback = defaultCardSize(key);
      sizes.set(key, {
        w: Math.max(MIN_CARD_WIDTH, entry.w ?? fallback.w),
        h: Math.max(fallback.h, entry.h ?? fallback.h),
      });
    }
    return sizes;
  }, [layoutStore]);

  /** Automatic layout (upstream order + Fungu sizes), then the stored offsets. */
  const layout = useMemo(
    () =>
      layoutMap(visibleProjects, collapsedKeys(visibleProjects, expanded), cardSizes, {
        // Inside a project the card itself is the left anchor: no root card.
        root: viewProject === null,
      }),
    [visibleProjects, expanded, cardSizes, viewProject],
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
    if (viewProjectKey && !viewProject) setViewProjectKey(null);
  }, [viewProjectKey, viewProject]);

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
    panel,
    panelRows,
    openPanel,
    closePanel,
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
    toggleProject,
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

  // Keyboard: Esc clears, F2 renames a chat (or opens the project editor), Del
  // archives. While a menu, the panel or an inline rename is open, those keys belong
  // to it instead of the canvas.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Ctrl/⌘+K: the map palette. The app-level Command Center does not consume this
      // key while the map is the main view (App.tsx), so it is free here; if anything
      // already handled it, leave it alone.
      if (
        !event.defaultPrevented &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (event.key === "Escape") {
        if (menu) return closeMenu();
        if (panel) return closePanel();
        if (renamingKey) return cancelRename();
        setSelectedKeys(new Set());
        return;
      }
      if (menu || panel || renamingKey) return;
      const keys = [...selectedKeys];
      if (keys.length >= 2 && event.key === "Delete") {
        event.preventDefault();
        runSelectionAction("archive", keys, () => setSelectedKeys(new Set()));
        return;
      }
      if (!selectedKey) return;
      const node = displayNodeByKey.get(selectedKey);
      if (event.key === "F2") {
        event.preventDefault();
        if (node?.task) startRename(selectedKey);
        else if (node?.project && !node.project.unassigned) openEdit(selectedKey);
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        runSelectionAction("archive", [selectedKey], () => setSelectedKeys(new Set()));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    menu,
    panel,
    renamingKey,
    selectedKey,
    selectedKeys,
    displayNodeByKey,
    closeMenu,
    closePanel,
    cancelRename,
    runSelectionAction,
    startRename,
    openEdit,
  ]);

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

  /** Selection restricted to chat cards: projects cannot be pinned or archived in bulk. */
  const selectedTasks = useMemo(
    () =>
      [...selectedKeys]
        .map((key) => displayNodeByKey.get(key))
        .filter((node): node is (typeof displayLayout.nodes)[number] => Boolean(node?.task)),
    [selectedKeys, displayNodeByKey, displayLayout.nodes],
  );
  const multiSelected = selectedTasks.length >= 2;
  const selectedBoxes = selectedTasks.map((node) => ({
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
        onCreateProject={openCreate}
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
          <svg
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            width={1}
            height={1}
            aria-hidden="true"
          >
            <defs>
              <marker
                id="fungu-map-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M0,0 L10,5 L0,10 z" className="fungu-edge-arrow" />
              </marker>
            </defs>
            {layout.edges.map((edge) => {
              const from = wireBoxes.get(edge.from);
              const to = wireBoxes.get(edge.to);
              if (!from || !to) return null;
              return (
                <path
                  key={`${edge.from}>${edge.to}`}
                  d={wirePath(from, to)}
                  className="fungu-edge"
                  markerEnd="url(#fungu-map-arrow)"
                />
              );
            })}
          </svg>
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
            countLabel={t("selectionCount", { count: selectedTasks.length })}
            pinState={selectionPinState(selectedTasks.map((node) => node.task?.pinned ?? false))}
            labels={{
              pin: t("selectionPin"),
              move: t("selectionMove"),
              archive: t("selectionArchive"),
              delete: t("selectionDelete"),
              clear: t("selectionClear"),
            }}
            onAction={(action) =>
              runSelectionAction(
                action,
                selectedTasks.map((node) => node.key),
                () => setSelectedKeys(new Set()),
              )
            }
          />
        ) : null}

        {panel ? (
          <MapChatsPanel
            key={`${panel.key}:${panel.tab}`}
            title={panelTitle}
            path={panelProject?.primaryPath}
            rows={panelRows}
            initialTab={panel.tab}
            busyId={busyKey}
            onOpen={(row) => onOpenTask(row.workspacePath, row.id, row.workspaceIdentity)}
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
