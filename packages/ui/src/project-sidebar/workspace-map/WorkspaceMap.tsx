import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import {
  MAP_PAD,
  applyFilters,
  clamp,
  countStatuses,
  fitTransform,
  layoutMap,
  mapProjectsFromTree,
  wirePath,
  type MapFilters,
  type MapProject,
  type MapTask,
} from "./model.js";
import {
  AMBER,
  CanvasButton,
  FilterChip,
  LegendItem,
  ProjectNode,
  RootNode,
  TaskNode,
} from "./WorkspaceNodes.js";

/**
 * Peta Proyek (K-72, T-179): the main view of the window is a canvas of projects
 * and chats, flowing from the root on the left to the project cards and their
 * chats on the right.
 *
 * Data comes from the upstream `useProjectDirectory()` tree, so nothing new is
 * persisted and task activity keeps flowing through the existing sidecar (see
 * `workspace-map/model.ts`). Colors are upstream tokens; the only Fungu accent is
 * the amber ring on the chat that is currently open.
 *
 * Interaction rules (K-09): dragging and wheel-zoom follow the mouse with no
 * easing; every layout change animates over ~0.4s.
 */

const WHEEL_ZOOM_SPEED = 0.0015;
const BUTTON_ZOOM_STEP = 1.2;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 1.6;

const EMPTY_FILTERS: MapFilters = { attentionOnly: false, hideDone: false };

interface CanvasView {
  scale: number;
  x: number;
  y: number;
}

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

/**
 * Camera position, mirrored to localStorage.
 *
 * The map unmounts while a chat is open (K-72: "kamera tersimpan"), so the pan/zoom
 * has to survive outside React state. Values are validated on read; a corrupt entry
 * simply falls back to the top-left corner.
 */
const VIEW_STORAGE_KEY = "fungu:project-map:view";

function readView(): CanvasView {
  try {
    const raw = window.localStorage.getItem(VIEW_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object") return { scale: 1, x: MAP_PAD, y: MAP_PAD };
    const { scale, x, y } = parsed as Partial<CanvasView>;
    if (![scale, x, y].every((value) => typeof value === "number" && Number.isFinite(value))) {
      return { scale: 1, x: MAP_PAD, y: MAP_PAD };
    }
    return {
      scale: clamp(scale as number, MIN_ZOOM, MAX_ZOOM),
      x: x as number,
      y: y as number,
    };
  } catch {
    return { scale: 1, x: MAP_PAD, y: MAP_PAD };
  }
}

function persistView(view: CanvasView): void {
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify(view));
  } catch {
    // ignore
  }
}

export interface WorkspaceMapProps {
  /** Workspace whose active chat gets highlighted. */
  workspacePath: string;
  workspaceIdentity?: string;
  /** Open a chat from the map; switching the main view stays the caller's job. */
  onOpenTask(workspacePath: string, taskId: string, workspaceIdentity?: string): void;
}

export const WorkspaceMap = memo(function WorkspaceMap({
  workspacePath,
  workspaceIdentity,
  onOpenTask,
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
  const [view, setView] = useState<CanvasView>(readView);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  // Zoom follows the active workspace's task, so the map opens where the user is.
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  const activeTaskId = useZCodeSessionStore(
    (state) => state.workspaces[workspaceKey]?.activeTaskId ?? null,
  );

  const visibleProjects = useMemo(() => applyFilters(projects, filters), [projects, filters]);
  const layout = useMemo(
    () => layoutMap(visibleProjects, collapsedKeys(visibleProjects, expanded)),
    [visibleProjects, expanded],
  );
  const nodeByKey = useMemo(() => new Map(layout.nodes.map((node) => [node.key, node])), [layout]);

  const totals = useMemo(() => {
    const tasks = projects.flatMap((project) => project.tasks);
    return { projects: projects.length, tasks: tasks.length, counts: countStatuses(tasks) };
  }, [projects]);

  // Measure the canvas so the fit button and the first layout have real sizes.
  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setViewport({ w: rect.width, h: rect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = useCallback(() => {
    if (!viewport.w || !viewport.h) return;
    setView(fitTransform(layout, viewport));
  }, [layout, viewport]);

  // Save the camera once the gesture settles: panning writes on every pointer move.
  useEffect(() => {
    const timer = window.setTimeout(() => persistView(view), 300);
    return () => window.clearTimeout(timer);
  }, [view]);

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setView((current) => {
      const nextScale = clamp(current.scale * factor, MIN_ZOOM, MAX_ZOOM);
      const ratio = nextScale / current.scale;
      return {
        scale: nextScale,
        x: cx - (cx - current.x) * ratio,
        y: cy - (cy - current.y) * ratio,
      };
    });
  }, []);

  // Wheel: plain scroll pans, Ctrl/⌘+scroll zooms around the pointer. Native listener so
  // the browser's page zoom never kicks in.
  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const rect = element.getBoundingClientRect();
        zoomAt(
          Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED * 4),
          event.clientX - rect.left,
          event.clientY - rect.top,
        );
        return;
      }
      event.preventDefault();
      setView((current) => ({
        ...current,
        x: current.x - event.deltaX,
        y: current.y - event.deltaY,
      }));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // Drag to pan (mouse and touch), ignoring gestures that start on a node or a button.
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [panning, setPanning] = useState(false);
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    if ((event.target as HTMLElement).closest("[data-map-node='true'], button")) return;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: view.x,
      originY: view.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setPanning(true);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = drag.current;
    if (!session || session.pointerId !== event.pointerId) return;
    setView((current) => ({
      ...current,
      x: session.originX + (event.clientX - session.startX),
      y: session.originY + (event.clientY - session.startY),
    }));
  };
  const endPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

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

  // Reveal the active chat: expand its project first, then pan it into view. The
  // layout dependency matters — a collapsed project has no task node to reveal yet.
  // The very first run only expands the branch: the map is the main view now, so it
  // opens at the top (root and first projects) instead of jumping to one chat.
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
    const node = layout.nodes.find((item) => item.task?.id === taskId);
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
    setView((current) => {
      const left = current.x + node.x * current.scale;
      const top = current.y + node.y * current.scale;
      const right = left + node.w * current.scale;
      const bottom = top + node.h * current.scale;
      if (left >= 0 && top >= 0 && right <= viewport.w && bottom <= viewport.h) return current;
      const minX = Math.min(MAP_PAD, viewport.w - layout.width * current.scale - MAP_PAD);
      const minY = Math.min(MAP_PAD, viewport.h - layout.height * current.scale - MAP_PAD);
      return {
        ...current,
        x: Math.min(MAP_PAD, Math.max(minX, viewport.w / 3 - node.x * current.scale)),
        y: Math.min(MAP_PAD, Math.max(minY, viewport.h / 3 - node.y * current.scale)),
      };
    });
  }, [expanded, layout, projects, viewport.h, viewport.w]);

  const meta = t("meta", {
    projects: totals.projects,
    tasks: totals.tasks,
    attention: totals.counts.attention ?? 0,
  });
  const attentionCount = totals.counts.attention ?? 0;
  const allActive = !filters.attentionOnly && !filters.hideDone;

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
          "relative min-h-0 flex-1 overflow-hidden bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] bg-[size:24px_24px]",
          panning ? "cursor-grabbing" : "cursor-grab",
        )}
        data-testid="project-map-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        <div
          className="absolute left-0 top-0 origin-top-left will-change-transform"
          style={{
            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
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
              const from = nodeByKey.get(edge.from);
              const to = nodeByKey.get(edge.to);
              if (!from || !to) return null;
              return (
                <path
                  key={`${edge.from}>${edge.to}`}
                  d={wirePath(from, to)}
                  fill="none"
                  className="stroke-border-hover"
                  strokeWidth={1.25}
                  opacity={0.7}
                />
              );
            })}
          </svg>
          {layout.nodes.map((node) =>
            node.kind === "root" ? (
              <RootNode
                key={node.key}
                x={node.x}
                y={node.y}
                w={node.w}
                h={node.h}
                title={t("root")}
                summary={t("rootSummary", {
                  projects: totals.projects,
                  tasks: totals.tasks,
                })}
              />
            ) : node.project ? (
              <ProjectNode
                key={node.key}
                project={node.project}
                x={node.x}
                y={node.y}
                w={node.w}
                h={node.h}
                expanded={expanded.has(node.key)}
                onToggle={() => toggleProject(node.key)}
              />
            ) : node.task ? (
              <TaskNode
                key={node.key}
                task={node.task}
                x={node.x}
                y={node.y}
                w={node.w}
                h={node.h}
                active={activeTaskId === node.task.id}
                onOpen={openTask}
              />
            ) : null,
          )}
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

        <div className="absolute bottom-3.5 right-3.5 flex flex-col gap-px rounded-lg border border-border bg-card p-0.5 shadow-sm">
          <CanvasButton
            label={t("zoomIn")}
            onClick={() => zoomAt(BUTTON_ZOOM_STEP, viewport.w / 2, viewport.h / 2)}
          >
            +
          </CanvasButton>
          <CanvasButton label={t("fit")} onClick={fit}>
            ⛶
          </CanvasButton>
          <CanvasButton
            label={t("zoomOut")}
            onClick={() => zoomAt(1 / BUTTON_ZOOM_STEP, viewport.w / 2, viewport.h / 2)}
          >
            −
          </CanvasButton>
        </div>
        <div className="pointer-events-none absolute bottom-3.5 left-3.5 rounded bg-background/82 px-1.5 py-0.5 text-[10.5px] text-foreground-subtlest">
          {t("hint")}
        </div>
      </div>
    </div>
  );
});
