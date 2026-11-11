import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  ChevronRight,
  LoaderCircle,
  Maximize2,
  Minimize2,
  PanelLeft,
} from "lucide-react";
import "@/project-sidebar/peta/peta-rail.css";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import type { ProjectSidebarProps } from "@/project-sidebar/contract.js";
import {
  MAP_BADGED_STATUSES,
  MAP_PAD,
  MAP_PILLED_STATUSES,
  MAP_TASK_INDENT,
  applyFilters,
  countStatuses,
  fitTransform,
  layoutMap,
  mapProjectsFromTree,
  wirePath,
  type MapFilters,
  type MapProject,
  type MapTask,
  type MapTaskStatus,
} from "@/project-sidebar/peta/model.js";

/**
 * Peta Proyek (K-70): the left sidebar becomes a canvas of projects and chats.
 *
 * The upstream Projects/Tasks lists are gone from this panel. Data comes from the
 * same `useProjectDirectory()` tree the lists used, so nothing new is persisted and
 * task activity keeps flowing through the existing sidecar (see `peta/model.ts`).
 *
 * Interaction rules (K-09): dragging and wheel-zoom follow the mouse with no
 * easing; every layout change animates over ~0.4s.
 */

const STATUS_VAR: Record<MapTaskStatus, string> = {
  attention: "--map-status-attention",
  failed: "--map-status-failed",
  running: "--map-status-running",
  waiting: "--map-status-waiting",
  draft: "--map-status-draft",
  idle: "--map-status-idle",
  done: "--map-status-done",
};

/** Status colors borrowed from the mockup (`design/acuan/Fungu Peta Proyek v2.html`). */
const MAP_STATUS_VARS = {
  "--map-status-attention": "#d98a2b",
  "--map-status-running": "#2f9e6e",
  "--map-status-done": "#5f87b3",
  "--map-status-idle": "#9c968c",
  "--map-status-failed": "#cc5a50",
  "--map-status-waiting": "#7d7ab8",
  "--map-status-draft": "#8a8782",
} as CSSProperties;

const WHEEL_ZOOM_SPEED = 0.0015;
const BUTTON_ZOOM_STEP = 1.2;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 1.6;

/** Full screen is a temporary "look around" state; rail keeps the map as a thin strip. */
export type MapMode = "panel" | "full" | "rail";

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

export const PetaProyek = memo(function PetaProyek({
  props,
  mode,
  onModeChange,
}: {
  props: ProjectSidebarProps;
  mode: MapMode;
  onModeChange(mode: MapMode): void;
}) {
  const full = mode === "full";
  const rail = mode === "rail";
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
  const [view, setView] = useState<CanvasView>({ scale: 1, x: MAP_PAD, y: MAP_PAD });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  // Zoom follows the active workspace's task, so the map opens where the user is.
  const workspaceKey = props.workspaceIdentity?.trim() || props.workspacePath;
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
  }, [rail]);

  const fit = useCallback(() => {
    if (!viewport.w || !viewport.h) return;
    setView(fitTransform(layout, viewport));
  }, [layout, viewport]);

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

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
  }, [rail, zoomAt]);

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
      props.onSelectTask(task.workspacePath, task.id, task.workspaceIdentity, undefined, undefined);
      // Opening a chat returns to work: a full-screen look-around ends here.
      if (mode === "full") onModeChange("panel");
    },
    [mode, onModeChange, props],
  );

  useEffect(() => {
    if (!full && !rail) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onModeChange("panel");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full, onModeChange, rail]);

  // Reveal the active chat: expand its project first, then scroll it into view. The
  // layout dependency matters — a collapsed project has no task node to scroll to yet.
  const pendingReveal = useRef<string | null>(null);
  useEffect(() => {
    pendingReveal.current = activeTaskId ?? null;
  }, [activeTaskId]);

  useEffect(() => {
    const taskId = pendingReveal.current;
    if (!taskId || !viewport.h) return;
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
    setView((current) => {
      const top = current.y + node.y * current.scale;
      const bottom = top + node.h * current.scale;
      if (top >= 0 && bottom <= viewport.h) return current;
      const target = viewport.h / 3 - node.y * current.scale;
      const minY = Math.min(MAP_PAD, viewport.h - layout.height * current.scale - MAP_PAD);
      return { ...current, y: Math.min(MAP_PAD, Math.max(minY, target)) };
    });
  }, [expanded, layout, projects, viewport.h]);

  const meta = t("meta", {
    projects: totals.projects,
    tasks: totals.tasks,
    attention: totals.counts.attention ?? 0,
  });
  const badgeCount = (status: MapTaskStatus) => totals.counts[status] ?? 0;

  if (rail) {
    const railAttention = projects
      .flatMap((project) => project.tasks)
      .filter((task) => task.status === "attention").length;
    return (
      <div
        className="flex h-full min-h-0 cursor-pointer flex-col border-t border-border/50"
        data-map-rail="true"
        data-testid="project-map-rail"
        // The mockup lets the whole rail reopen the map, not only the icon.
        onClick={() => onModeChange("panel")}
      >
        <div className="flex flex-1 flex-col items-center gap-3 py-4">
          <ControlHintTooltip title={t("show")}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("show")}
              data-testid="project-map-rail-open"
              onClick={() => onModeChange("panel")}
            >
              <PanelLeft className="size-4" />
            </Button>
          </ControlHintTooltip>
          {railAttention > 0 ? (
            <span
              className="flex size-5 items-center justify-center rounded-full text-[10px] font-semibold text-white"
              style={{ backgroundColor: `var(${STATUS_VAR.attention})` }}
              aria-label={t("status.attention")}
            >
              {railAttention}
            </span>
          ) : null}
          <span
            aria-hidden="true"
            className="mt-auto select-none pb-4 text-[10px] uppercase tracking-[0.12em] text-foreground-subtlest [writing-mode:vertical-rl]"
          >
            {t("railHint")}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-col border-t border-border/50",
        // Full screen covers the chat column while it lasts; the sidebar itself is
        // `overflow-hidden`, so the map stays inside its own panel.
        full ? "bg-background" : "bg-background/60",
      )}
      data-testid="project-map"
      style={MAP_STATUS_VARS}
      aria-label={t("title")}
    >
      <div className="flex items-center gap-1 px-2 pb-2 pt-3">
        <div className="min-w-0 flex-1 px-1.5">
          <div className="truncate text-ui-base font-medium text-foreground">{t("title")}</div>
          <div
            className="truncate text-ui-xs text-foreground-subtlest"
            data-testid="project-map-meta"
          >
            {meta}
          </div>
        </div>
        <ControlHintTooltip title={full ? t("restore") : t("fullscreen")} shortcut="Esc">
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-foreground-subtle hover:text-foreground"
            aria-label={full ? t("restore") : t("fullscreen")}
            aria-pressed={full}
            data-testid="project-map-fullscreen"
            onClick={() => onModeChange(full ? "panel" : "full")}
          >
            {full ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </Button>
        </ControlHintTooltip>
        <ControlHintTooltip title={t("hide")}>
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-foreground-subtle hover:text-foreground"
            aria-label={t("hide")}
            data-testid="project-map-hide"
            onClick={() => onModeChange("rail")}
          >
            <PanelLeft className="size-3.5" />
          </Button>
        </ControlHintTooltip>
      </div>

      <div className="flex items-center gap-3 overflow-hidden px-3.5 pb-2">
        <FilterToggle
          active={filters.attentionOnly}
          label={t("filter.attention")}
          count={badgeCount("attention")}
          color={`var(${STATUS_VAR.attention})`}
          onClick={() =>
            setFilters((current) => ({ ...current, attentionOnly: !current.attentionOnly }))
          }
        />
        <FilterToggle
          active={filters.hideDone}
          label={t("filter.hideDone")}
          onClick={() => setFilters((current) => ({ ...current, hideDone: !current.hideDone }))}
        />
      </div>

      <div
        ref={canvasRef}
        className={cn(
          "relative min-h-0 flex-1 overflow-hidden",
          panning ? "cursor-grabbing" : "cursor-grab",
        )}
        data-testid="project-map-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
      >
        <div className="pointer-events-none absolute inset-0 opacity-[0.5] [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:20px_20px]" />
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
                  opacity={0.8}
                />
              );
            })}
          </svg>
          {layout.nodes.map((node) =>
            node.project ? (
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

        <div className="absolute bottom-2.5 right-2.5 flex flex-col gap-px rounded-lg border border-border bg-surface p-0.5 shadow-sm">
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
        <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-background/85 px-1.5 py-0.5 text-[10.5px] text-foreground-subtlest">
          {t("hint")}
        </div>
      </div>
    </div>
  );
});

const ProjectNode = memo(function ProjectNode({
  project,
  x,
  y,
  w,
  h,
  expanded,
  onToggle,
}: {
  project: MapProject;
  x: number;
  y: number;
  w: number;
  h: number;
  expanded: boolean;
  onToggle(): void;
}) {
  const counts = project.tasks.reduce<Partial<Record<MapTaskStatus, number>>>((acc, task) => {
    acc[task.status] = (acc[task.status] ?? 0) + 1;
    return acc;
  }, {});
  const total = project.tasks.length;
  const bars = (Object.keys(STATUS_VAR) as MapTaskStatus[]).filter((status) => counts[status]);
  return (
    <div
      data-map-node="true"
      data-kind="project"
      data-testid="project-map-project"
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      aria-label={project.name}
      className={cn(
        "absolute flex cursor-pointer flex-col justify-center gap-1 rounded-lg border-2 border-border bg-surface px-2.5 py-1.5 text-left transition-[border-color] hover:border-border-hover",
        !project.online && "opacity-60",
      )}
      style={{ left: x, top: y, width: w, height: h }}
      onClick={onToggle}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onToggle();
      }}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="flex size-4 shrink-0 items-center justify-center text-foreground-subtle">
          {expanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
        </span>
        <span className="min-w-0 flex-1 truncate text-ui-sm font-semibold text-foreground">
          {project.name}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {MAP_BADGED_STATUSES.filter((status) => counts[status]).map((status) => (
            <span
              key={status}
              className="text-[10.5px] font-semibold tabular-nums"
              style={{ color: `var(${STATUS_VAR[status]})` }}
            >
              {counts[status]}
            </span>
          ))}
        </span>
      </div>
      <div className="flex gap-0.5" style={{ height: 2 }}>
        {bars.map((status) => (
          <span
            key={status}
            className="h-full rounded-full opacity-90"
            style={{
              width: `${((counts[status] ?? 0) / Math.max(1, total)) * 100}%`,
              backgroundColor: `var(${STATUS_VAR[status]})`,
            }}
          />
        ))}
      </div>
      <div className="truncate text-[10.5px] tabular-nums text-foreground-subtlest">
        {project.online ? `${total} chat` : `${total} chat · offline`}
      </div>
    </div>
  );
});

const TaskNode = memo(function TaskNode({
  task,
  x,
  y,
  w,
  h,
  active,
  onOpen,
}: {
  task: MapTask;
  x: number;
  y: number;
  w: number;
  h: number;
  active: boolean;
  onOpen(task: MapTask): void;
}) {
  const { intl } = useZCodeIntl();
  const color = `var(${STATUS_VAR[task.status]})`;
  return (
    <button
      type="button"
      data-map-node="true"
      data-kind="task"
      data-testid="project-map-task"
      aria-current={active ? "true" : undefined}
      title={task.title}
      className={cn(
        "absolute flex items-center gap-2 rounded-md border bg-surface px-2.5 text-left transition-[border-color,box-shadow] duration-200",
        active ? "border-foreground-subtle shadow-sm" : "border-border hover:border-border-hover",
      )}
      style={{ left: x, top: y, width: w, height: h, paddingLeft: MAP_TASK_INDENT }}
      onClick={() => onOpen(task)}
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate text-ui-sm text-foreground">{task.title}</span>
      {task.status === "running" ? (
        <LoaderCircle className="size-3 shrink-0 animate-spin" style={{ color }} />
      ) : MAP_PILLED_STATUSES.includes(task.status) ? (
        <span
          className="shrink-0 rounded-full px-1.5 text-[10px] font-semibold"
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` }}
        >
          {intl.formatMessage({ id: `map.status.${task.status}` })}
        </span>
      ) : null}
    </button>
  );
});

function FilterToggle({
  active,
  label,
  count,
  color,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  color?: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex shrink-0 items-center gap-1.5 border-b-[1.5px] pb-0.5 text-ui-xs transition-colors",
        active
          ? "border-foreground text-foreground"
          : "border-transparent text-foreground-subtle hover:text-foreground",
      )}
    >
      {color ? <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} /> : null}
      {label}
      {count ? <span className="tabular-nums text-foreground-subtlest">{count}</span> : null}
    </button>
  );
}

function CanvasButton({
  label,
  children,
  onClick,
}: {
  label: string;
  children: ReactNode;
  onClick(): void;
}) {
  return (
    <ControlHintTooltip title={label}>
      <button
        type="button"
        aria-label={label}
        className="flex size-6 items-center justify-center rounded text-[13px] text-foreground-subtle hover:bg-hover hover:text-foreground"
        onClick={onClick}
      >
        {children}
      </button>
    </ControlHintTooltip>
  );
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}
