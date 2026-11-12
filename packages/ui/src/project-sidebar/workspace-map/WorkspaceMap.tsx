import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import {
  MAP_PAD,
  MAP_PROJECT_CARD,
  MAP_ROOT_CARD,
  MAP_ROOT_KEY,
  MAP_TASK_CARD,
  applyFilters,
  countStatuses,
  layoutMap,
  mapProjectsFromTree,
  wirePath,
  type MapFilters,
  type MapNode,
  type MapProject,
  type MapTask,
} from "./model.js";
import { dotGridStyle, type Camera } from "./gesture.js";
import { computeOffset, passesThreshold, roundOffset } from "./drag.js";
import { selectionAfterClick, singleSelection } from "./selection.js";
import {
  MIN_CARD_WIDTH,
  isResizeSide,
  resizeBox,
  resizeOffset,
  type Box,
  type ResizeResult,
  type ResizeSide,
} from "./resize.js";
import {
  applyStore,
  clearAllOffsets,
  clearSize,
  hasAnyOffset,
  offsetOf,
  readLayoutStore,
  setOffset,
  setSize,
  writeLayoutStore,
  type LayoutStore,
} from "./layout-store.js";
import {
  AMBER,
  CanvasButton,
  FilterChip,
  LegendItem,
  ProjectNode,
  RootNode,
  TaskNode,
} from "./WorkspaceNodes.js";
import { useCanvasCamera } from "./useCanvasCamera.js";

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
 */

const EMPTY_FILTERS: MapFilters = { attentionOnly: false, hideDone: false };
const BUTTON_ZOOM_STEP = 1.2;
const CORNER_RESET_MS = 400;
/** How long a click after a drag/resize is ignored (ms). */
const CLICK_SUPPRESS_MS = 350;

/**
 * Camera view id. The root view uses the base storage key; T-185 ("enter project")
 * will pass a project key here so every view remembers its own camera.
 */
const VIEW_ID: string | null = null;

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

/** Default card size of a node key, used as the floor when the user resized it. */
function defaultCardSize(key: string): { w: number; h: number } {
  if (key === MAP_ROOT_KEY) return MAP_ROOT_CARD;
  if (key.startsWith("task:")) return MAP_TASK_CARD;
  return MAP_PROJECT_CARD;
}

interface PanSession {
  pointerId: number;
  startX: number;
  startY: number;
  origin: Camera;
}

interface DragSession {
  pointerId: number;
  key: string;
  startX: number;
  startY: number;
  startOffset: { x: number; y: number };
  base: MapNode;
  moved: boolean;
}

interface ResizeSession {
  pointerId: number;
  key: string;
  side: ResizeSide;
  startX: number;
  startY: number;
  /** Box from the base layout (without offsets), so the saved offset stays correct. */
  base: Box;
  /** Box currently on screen (base layout plus the stored offset). */
  startBox: Box;
  configuredHeight: number | null;
  last: ResizeResult | null;
}

interface Preview {
  key: string;
  box: Box;
}

export interface WorkspaceMapProps {
  /** Workspace whose active chat gets highlighted. */
  workspacePath: string;
  workspaceIdentity?: string;
  /** Open a chat from the map; switching the main view stays the caller's job. */
  onOpenTask(workspacePath: string, taskId: string, workspaceIdentity?: string): void;
  /**
   * Prepared for T-184 (card menu). The map does not own rename/archive yet, so the
   * keyboard shortcuts only fire when a caller provides them.
   */
  onRenameSelected?(key: string): void;
  onArchiveSelected?(key: string): void;
}

export const WorkspaceMap = memo(function WorkspaceMap({
  workspacePath,
  workspaceIdentity,
  onOpenTask,
  onRenameSelected,
  onArchiveSelected,
}: WorkspaceMapProps) {
  const { intl } = useZCodeIntl();
  const { tree, availability, loading, error } = useProjectDirectory();
  const t = useCallback(
    (id: string, values?: Record<string, string | number>) =>
      intl.formatMessage({ id: `map.${id}` }, values),
    [intl],
  );

  const projects = useMemo(() => mapProjectsFromTree(tree, availability), [tree, availability]);
  const [filters, setFilters] = useState<MapFilters>({ attentionOnly: false, hideDone: false });
  const [expanded, setExpanded] = useState<Set<string>>(readExpanded);
  const [layoutStore, setLayoutStore] = useState<LayoutStore>(readLayoutStore);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const selectedKey = singleSelection(selectedKeys);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [panning, setPanning] = useState(false);

  const panRef = useRef<PanSession | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const resizeRef = useRef<ResizeSession | null>(null);
  const suppressClickUntilRef = useRef(0);
  const cornerPressRef = useRef<{ key: string; at: number } | null>(null);

  // Zoom follows the active workspace's task, so the map opens where the user is.
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  const activeTaskId = useZCodeSessionStore(
    (state) => state.workspaces[workspaceKey]?.activeTaskId ?? null,
  );

  const visibleProjects = useMemo(() => applyFilters(projects, filters), [projects, filters]);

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
    () => layoutMap(visibleProjects, collapsedKeys(visibleProjects, expanded), cardSizes),
    [visibleProjects, expanded, cardSizes],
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
    useCanvasCamera(layout, VIEW_ID);

  /** Boxes for the wires: the previewed card follows the pointer while dragging. */
  const wireBoxes = useMemo(() => {
    const previewNode = preview ? displayNodeByKey.get(preview.key) : undefined;
    if (!preview || !previewNode) return displayNodeByKey;
    const boxes = new Map(displayNodeByKey);
    boxes.set(preview.key, { ...previewNode, ...preview.box });
    return boxes;
  }, [displayNodeByKey, preview]);

  const totals = useMemo(() => {
    const tasks = projects.flatMap((project) => project.tasks);
    return { projects: projects.length, tasks: tasks.length, counts: countStatuses(tasks) };
  }, [projects]);

  // Node offsets and sizes are display state, so they are written as they change.
  useEffect(() => {
    writeLayoutStore(layoutStore);
  }, [layoutStore]);

  const updateLayoutStore = useCallback((updater: (store: LayoutStore) => LayoutStore) => {
    setLayoutStore((current) => updater(current));
  }, []);

  // Esc clears the selection. F2 (rename) and Delete (archive) are prepared for the
  // card menu in T-184: they only run when a caller provides the callback.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (event.key === "Escape") {
        setSelectedKeys(new Set());
        return;
      }
      if (!selectedKey) return;
      if (event.key === "F2" && onRenameSelected) {
        event.preventDefault();
        onRenameSelected(selectedKey);
      } else if (event.key === "Delete" && onArchiveSelected) {
        event.preventDefault();
        onArchiveSelected(selectedKey);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedKey, onRenameSelected, onArchiveSelected]);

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

  /** Reset every drag offset, keep the sizes, then fit again with the tween (T-066). */
  const resetPositions = useCallback(() => {
    updateLayoutStore((store) => clearAllOffsets(store));
    fit();
  }, [updateLayoutStore, fit]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    // A new gesture starts clean: any pending click suppression is irrelevant now.
    suppressClickUntilRef.current = 0;
    const target = event.target as HTMLElement;
    if (target.closest("[data-no-drag]")) return;

    const handle = target.closest<HTMLElement>("[data-resize-side]");
    const nodeElement = target.closest<HTMLElement>("[data-map-node]");
    const key = nodeElement?.dataset.mapKey;

    if (handle && nodeElement && key && event.button === 0) {
      const side = handle.dataset.resizeSide;
      const base = baseNodeByKey.get(key);
      const shown = displayNodeByKey.get(key);
      if (!base || !shown || !isResizeSide(side)) return;
      // Double press on the bottom-right corner = initial size. `dblclick` cannot be
      // used because the pointer is captured by the canvas (legacy T-092).
      const now = performance.now();
      const lastPress = cornerPressRef.current;
      cornerPressRef.current = side === "se" ? { key, at: now } : null;
      if (
        side === "se" &&
        lastPress &&
        lastPress.key === key &&
        now - lastPress.at < CORNER_RESET_MS
      ) {
        cornerPressRef.current = null;
        updateLayoutStore((store) => clearSize(store, key));
        return;
      }
      setDirect(cameraRef.current);
      resizeRef.current = {
        pointerId: event.pointerId,
        key,
        side,
        startX: event.clientX,
        startY: event.clientY,
        base,
        startBox: shown,
        configuredHeight: layoutStore[key]?.h ?? null,
        last: null,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      setPreview({ key, box: shown });
      event.preventDefault();
      return;
    }

    if (nodeElement && key && event.button === 0) {
      const base = baseNodeByKey.get(key);
      if (!base) return;
      setDirect(cameraRef.current);
      dragRef.current = {
        pointerId: event.pointerId,
        key,
        startX: event.clientX,
        startY: event.clientY,
        startOffset: offsetOf(layoutStore, key) ?? { x: 0, y: 0 },
        base,
        moved: false,
      };
      return;
    }

    setDirect(cameraRef.current);
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: cameraRef.current,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setPanning(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const resize = resizeRef.current;
    if (resize && resize.pointerId === event.pointerId) {
      const zoom = cameraRef.current.k;
      const result = resizeBox(
        resize.startBox,
        resize.side,
        (event.clientX - resize.startX) / zoom,
        (event.clientY - resize.startY) / zoom,
        resize.configuredHeight,
        () => defaultCardSize(resize.key).h,
      );
      resize.last = result;
      setPreview({ key: resize.key, box: result.box });
      return;
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved) {
        if (!passesThreshold(dx, dy)) return;
        drag.moved = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      // Follow the pointer immediately, no tween (K-09).
      const offset = computeOffset(drag.startOffset, dx, dy, cameraRef.current.k);
      setPreview({
        key: drag.key,
        box: { ...drag.base, x: drag.base.x + offset.x, y: drag.base.y + offset.y },
      });
      return;
    }

    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    setDirect({
      ...pan.origin,
      x: pan.origin.x + (event.clientX - pan.startX),
      y: pan.origin.y + (event.clientY - pan.startY),
    });
  };

  const endPointer = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const resize = resizeRef.current;
    if (resize && resize.pointerId === event.pointerId) {
      resizeRef.current = null;
      setPreview(null);
      suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;
      if (!cancelled && resize.last) {
        const { box, height } = resize.last;
        const offset = roundOffset(resizeOffset(resize.base, box));
        updateLayoutStore((store) => {
          const withOffset = setOffset(store, resize.key, offset);
          return setSize(withOffset, resize.key, { w: box.w, h: height ?? undefined });
        });
        skipNextFit();
      }
      return;
    }

    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      dragRef.current = null;
      setPreview(null);
      if (!drag.moved) return;
      suppressClickUntilRef.current = performance.now() + CLICK_SUPPRESS_MS;
      if (cancelled) return;
      const offset = computeOffset(
        drag.startOffset,
        event.clientX - drag.startX,
        event.clientY - drag.startY,
        cameraRef.current.k,
      );
      updateLayoutStore((store) => setOffset(store, drag.key, offset));
      return;
    }

    const pan = panRef.current;
    if (pan && pan.pointerId === event.pointerId) {
      panRef.current = null;
      setPanning(false);
    }
  };

  /**
   * The click that follows a drag or resize must not select or open anything. Only a
   * click within a short window is swallowed, and toolbar controls are never touched:
   * a boolean flag could otherwise eat the next unrelated click when the browser does
   * not emit the follow-up click (pointer capture).
   */
  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (performance.now() > suppressClickUntilRef.current) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-no-drag]")) return;
    suppressClickUntilRef.current = 0;
    event.stopPropagation();
  };

  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-resize-side]")) return;
    const node = target.closest<HTMLElement>("[data-map-node]");
    const key = node?.dataset.mapKey;
    if (node && key) {
      const additive = event.ctrlKey || event.metaKey;
      setSelectedKeys((current) => selectionAfterClick(current, key, additive));
      // Legacy parity: a plain click on a chat opens it, while a project click only
      // selects (double-click folds/unfolds). Ctrl/⌘+click never opens anything.
      if (!additive && node.dataset.kind === "task") {
        const task = displayNodeByKey.get(key)?.task;
        if (task) openTask(task);
      }
      return;
    }
    if (target === event.currentTarget || target.dataset.mapWorld === "true") {
      setSelectedKeys(new Set());
    }
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-resize-side]")) return;
    if (event.ctrlKey || event.metaKey) return;
    const node = target.closest<HTMLElement>("[data-map-node]");
    const key = node?.dataset.mapKey;
    if (!node || !key) return; // Double-clicking the background is deferred to T-181/T-184.
    if (node.dataset.kind === "project") toggleProject(key);
    else if (node.dataset.kind === "task") {
      const task = displayNodeByKey.get(key)?.task;
      if (task) openTask(task);
    }
  };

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
  }, [expanded, displayLayout, projects, viewport.h, viewport.w, animate]);

  const meta = t("meta", {
    projects: totals.projects,
    tasks: totals.tasks,
    attention: totals.counts.attention ?? 0,
  });
  const attentionCount = totals.counts.attention ?? 0;
  const allActive = !filters.attentionOnly && !filters.hideDone;
  const canReset = hasAnyOffset(layoutStore);

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-background"
      data-testid="project-map"
      aria-label={t("title")}
    >
      <div
        className="flex h-[54px] shrink-0 items-center gap-2.5 border-b border-border px-4"
        data-testid="project-map-toolbar"
      >
        <div className="grid min-w-0 leading-tight">
          <b className="truncate text-ui-lg font-semibold text-foreground">{t("title")}</b>
          <span
            className="truncate text-ui-xs tabular-nums text-foreground-subtlest"
            data-testid="project-map-meta"
          >
            {meta}
          </span>
        </div>

        <div className="ml-1.5 hidden items-center gap-1 min-[520px]:flex">
          <FilterChip
            active={allActive}
            label={t("filter.all")}
            onClick={() => setFilters(EMPTY_FILTERS)}
          />
          <FilterChip
            active={filters.attentionOnly}
            label={t("filter.attention")}
            count={attentionCount}
            dotColor={`var(${AMBER})`}
            onClick={() =>
              setFilters((current) => ({ ...current, attentionOnly: !current.attentionOnly }))
            }
          />
          <FilterChip
            active={filters.hideDone}
            label={t("filter.hideDone")}
            onClick={() => setFilters((current) => ({ ...current, hideDone: !current.hideDone }))}
          />
        </div>

        <span className="min-w-0 flex-1" />

        <div
          className="hidden items-center gap-3 text-[10.5px] text-foreground-subtlest min-[1120px]:flex"
          aria-hidden="true"
        >
          <LegendItem status="attention" label={t("status.attention")} />
          <LegendItem status="running" label={t("status.running")} />
          <LegendItem status="waiting" label={t("status.waiting")} />
          <LegendItem status="done" label={t("status.done")} />
        </div>
      </div>

      <div
        ref={canvasRef}
        className={cn(
          "group relative min-h-0 flex-1 touch-none overflow-hidden",
          panning || preview ? "cursor-grabbing" : "cursor-grab",
        )}
        data-testid="project-map-canvas"
        data-dragging={preview ? "true" : undefined}
        style={dotGridStyle(camera)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => endPointer(event, false)}
        onPointerCancel={(event) => endPointer(event, true)}
        onClickCapture={onClickCapture}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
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
            {layout.edges.map((edge) => {
              const from = wireBoxes.get(edge.from);
              const to = wireBoxes.get(edge.to);
              if (!from || !to) return null;
              return (
                <path
                  key={`${edge.from}>${edge.to}`}
                  d={wirePath(from, to)}
                  fill="none"
                  className="stroke-border-hover transition-[d] duration-[400ms] ease-[cubic-bezier(0.65,0,0.35,1)] group-data-[dragging=true]:transition-none motion-reduce:transition-none"
                  strokeWidth={1.25}
                  opacity={0.7}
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
                summary={t("rootSummary", {
                  projects: totals.projects,
                  tasks: totals.tasks,
                })}
                selected={selected}
              />
            ) : node.project ? (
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
                toggleLabel={t("toggleProject", { name: node.project.name })}
                onToggle={() => toggleProject(node.key)}
              />
            ) : node.task ? (
              <TaskNode
                key={node.key}
                nodeKey={node.key}
                task={node.task}
                x={box.x}
                y={box.y}
                w={box.w}
                h={box.h}
                active={activeTaskId === node.task.id}
                selected={selected}
                onOpen={openTask}
              />
            ) : null;
          })}
        </div>

        {!layout.nodes.length && !loading ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
            <p className="text-ui-sm text-foreground-subtle">
              {error ? error : filters.attentionOnly ? t("empty.attention") : t("empty")}
            </p>
          </div>
        ) : null}
        {loading && !layout.nodes.length ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <LoaderCircle className="size-4 animate-spin text-foreground-subtle" />
          </div>
        ) : null}
        {error && layout.nodes.length ? (
          <p
            role="alert"
            className="absolute inset-x-3 bottom-10 rounded-md bg-surface px-2 py-1 text-ui-xs text-destructive"
          >
            {error}
          </p>
        ) : null}

        <div
          className="absolute bottom-3.5 right-3.5 flex flex-col gap-px rounded-lg border border-border bg-card p-0.5 shadow-sm"
          data-no-drag="true"
        >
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
        <div className="pointer-events-none absolute bottom-3.5 left-3.5 rounded bg-background/82 px-1.5 py-0.5 text-[10.5px] text-foreground-subtlest">
          {t("hint")}
        </div>
      </div>
    </div>
  );
});
