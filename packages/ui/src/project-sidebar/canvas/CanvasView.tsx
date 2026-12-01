import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ChevronDown, LayoutGrid, Maximize2, Minus, Plus } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import type {
  ProjectSidebarProps,
  ProjectSidebarView,
  ProjectTree,
  VirtualProject,
} from "@/project-sidebar/contract.js";
import {
  buildCanvasModel,
  canvasBounds,
  canvasEdgePath,
  type CanvasNode,
  type CanvasPositions,
  type CanvasProjectNode,
  type CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  readCanvasState,
  writeCanvasState,
  type CanvasCamera,
} from "@/project-sidebar/canvas/canvas-storage.js";
import { CanvasHud, useCanvasHudAutoHide } from "@/project-sidebar/canvas/CanvasHud.js";
import "@/project-sidebar/canvas/canvas.css";

const CANVAS_NODE_DRAG_THRESHOLD_PX = 3;
const CANVAS_ZOOM_MIN = 0.2;
const CANVAS_ZOOM_MAX = 2;
const CANVAS_VIEW_PADDING_PX = 28;
const CANVAS_DOT_SIZE_PX = 22;
const CANVAS_HINT_VISIBLE_MS = 9000;
const CANVAS_SAVE_DEBOUNCE_MS = 300;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

type CanvasDragState = {
  mode: "pan" | "node";
  pointerId: number;
  key?: string;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  moved: boolean;
};

export interface CanvasViewProps {
  tree: ProjectTree;
  projects: readonly VirtualProject[];
  workspaceKey: string;
  loading?: boolean;
  error?: string | null;
  /** Mode kanvas penuh: sidebar tidak merender nav/judul/footer, aksinya lewat HUD ini. */
  view: ProjectSidebarView;
  onViewChange(view: ProjectSidebarView): void;
  onOpenFocus(): void;
  onSelectTask: ProjectSidebarProps["onSelectTask"];
  onCreateTask?(): void;
  onCreateProject?(): void;
  onOpenCommandCenter?(): void;
  onOpenSettings?(): void;
  onOpenAutomations?(): void;
  onOpenPluginStore?(): void;
  /** Opsi A (docs/fungu/kanvas.md): chat baru langsung di project node; null = tanpa proyek. */
  onCreateTaskInProject?(project: VirtualProject | null): void;
}

/**
 * Fungu canvas view (docs/fungu/kanvas.md).
 *
 * Reads the focus-filtered sidebar tree; writes only renderer-local layout state
 * (drag positions, collapsed projects, camera). Opening a chat uses the same
 * navigation path as a task row. No DB, protocol, or Host change.
 */
export const CanvasView = memo(function CanvasView({
  tree,
  projects,
  workspaceKey,
  loading = false,
  error = null,
  view,
  onViewChange,
  onOpenFocus,
  onSelectTask,
  onCreateTask,
  onCreateProject,
  onOpenCommandCenter,
  onOpenSettings,
  onOpenAutomations,
  onOpenPluginStore,
  onCreateTaskInProject,
}: CanvasViewProps) {
  const { intl } = useZCodeIntl();
  const [initialState] = useState(() => readCanvasState(workspaceKey));
  const [positions, setPositions] = useState<CanvasPositions>(initialState.positions);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(initialState.collapsed));
  const [camera, setCamera] = useState<CanvasCamera>(initialState.camera ?? { x: 0, y: 0, k: 1 });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedProjectKey, setSelectedProjectKey] = useState<string | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [hintHidden, setHintHidden] = useState(false);
  // HUD menyingkir saat kanvas digeser/di-zoom (bukan saat klik biasa) lalu kembali.
  const { hidden: hudHidden, hold: holdHudAside, release: releaseHud } = useCanvasHudAutoHide();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef(camera);
  const userAdjustedRef = useRef(Boolean(initialState.camera));
  const didInitialFitRef = useRef(false);
  const fitViewRef = useRef<() => void>(() => {});
  const modelRef = useRef<ReturnType<typeof buildCanvasModel> | null>(null);
  const positionsRef = useRef(positions);
  const collapsedRef = useRef(collapsed);
  const dragStateRef = useRef<CanvasDragState | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const markerId = `fungu-canvas-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const model = useMemo(
    () => buildCanvasModel(tree, projects, collapsed, positions),
    [tree, projects, collapsed, positions],
  );
  modelRef.current = model;

  const activeTaskKeysValue = useZCodeSessionStore((state) => {
    const keys: string[] = [];
    for (const [workspaceKeyValue, workspace] of Object.entries(state.workspaces)) {
      if (workspace.activeTaskId) {
        keys.push(`${workspaceKeyValue}\u0000${workspace.activeTaskId}`);
      }
    }
    return keys.join("\u0001");
  });
  const activeTaskKeys = useMemo(
    () => new Set(activeTaskKeysValue ? activeTaskKeysValue.split("\u0001") : []),
    [activeTaskKeysValue],
  );
  const isTaskActive = useCallback(
    (task: CanvasTaskNode["task"]) => {
      const workspaceKeyValue = task.workspaceIdentity?.trim() || task.workspacePath;
      return activeTaskKeys.has(`${workspaceKeyValue}\u0000${task.taskId}`);
    },
    [activeTaskKeys],
  );

  const commitCamera = useCallback((next: CanvasCamera) => {
    cameraRef.current = next;
    setCamera(next);
  }, []);

  const fitView = useCallback(() => {
    const element = containerRef.current;
    if (!element) return;
    // 用 modelRef 读取最新模型，使 fitView 标识稳定：父级每次渲染都会传入新的 projects
    // 数组，model 随之重建；若依赖 model，fitView 每次渲染都换新引用，下面的初始化
    // effect 就会反复执行。
    const currentModel = modelRef.current;
    if (!currentModel) return;
    const bounds = canvasBounds(currentModel);
    if (bounds.width <= 0 || bounds.height <= 0) return;
    // HUD mengambang di atas; sisakan ruang ekstra supaya node tidak tertutup.
    const padX = CANVAS_VIEW_PADDING_PX;
    const padTop = CANVAS_VIEW_PADDING_PX + 26;
    const padBottom = CANVAS_VIEW_PADDING_PX + 22;
    const availWidth = element.clientWidth - padX * 2;
    const availHeight = element.clientHeight - padTop - padBottom;
    const scale = clamp(
      Math.min(availWidth / bounds.width, availHeight / bounds.height),
      CANVAS_ZOOM_MIN,
      1.1,
    );
    userAdjustedRef.current = false;
    commitCamera({
      k: scale,
      x: padX + (availWidth - bounds.width * scale) / 2 - bounds.x * scale,
      y: padTop + (availHeight - bounds.height * scale) / 2 - bounds.y * scale,
    });
  }, [commitCamera]);
  fitViewRef.current = fitView;

  useLayoutEffect(() => {
    // 只做一次初始取景（存盘 camera 或 fitView）。此前带存盘 camera 的分支没有
    // didInitialFit 守卫，父级数据刷新重建 model 时本 effect 会重新执行，把用户刚
    // 拖动后的视口套回挂载时的旧 camera（表现为松开鼠标约 1 秒后画布跳回原位）。
    if (didInitialFitRef.current) return;
    if (initialState.camera) {
      cameraRef.current = initialState.camera;
      setCamera(initialState.camera);
      userAdjustedRef.current = true;
      didInitialFitRef.current = true;
      return;
    }
    if (model.projects.length === 0) return;
    didInitialFitRef.current = true;
    fitView();
  }, [fitView, initialState.camera, model.projects.length]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (!userAdjustedRef.current) fitViewRef.current();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);
  useEffect(() => {
    positionsRef.current = positions;
  }, [positions]);
  useEffect(() => {
    collapsedRef.current = collapsed;
  }, [collapsed]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeCanvasState(workspaceKey, {
        positions: positionsRef.current,
        collapsed: Array.from(collapsedRef.current),
        camera: cameraRef.current,
      });
    }, CANVAS_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [camera, collapsed, positions, workspaceKey]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      writeCanvasState(workspaceKey, {
        positions: positionsRef.current,
        collapsed: Array.from(collapsedRef.current),
        camera: cameraRef.current,
      });
    };
  }, [workspaceKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => setHintHidden(true), CANVAS_HINT_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (selectedProjectKey && !model.nodeByKey.has(selectedProjectKey)) {
      setSelectedProjectKey(null);
    }
    if (selectedKey && !model.nodeByKey.has(selectedKey)) {
      setSelectedKey(null);
    }
  }, [model.nodeByKey, selectedKey, selectedProjectKey]);

  const toggleCollapsed = useCallback((key: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      collapsedRef.current = next;
      return next;
    });
  }, []);

  const activateNode = useCallback(
    (node: CanvasNode) => {
      if (node.kind === "task") {
        setSelectedKey(node.key);
        setSelectedProjectKey(null);
        void onSelectTask(
          node.task.workspacePath,
          node.task.taskId,
          node.task.workspaceIdentity,
          undefined,
          node.task.unreadAt,
        );
        return;
      }
      if (node.kind === "root") {
        setSelectedKey(node.key);
        setSelectedProjectKey(null);
        return;
      }
      setSelectedProjectKey((current) => (current === node.key ? null : node.key));
      setSelectedKey((current) => (current === node.key ? null : node.key));
    },
    [onSelectTask],
  );

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      const element = containerRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      const current = cameraRef.current;
      const nextScale = clamp(current.k * factor, CANVAS_ZOOM_MIN, CANVAS_ZOOM_MAX);
      userAdjustedRef.current = true;
      commitCamera({
        k: nextScale,
        x: localX - (localX - current.x) * (nextScale / current.k),
        y: localY - (localY - current.y) * (nextScale / current.k),
      });
    },
    [commitCamera],
  );

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setHintHidden(true);
      holdHudAside();
      releaseHud(650);
      const unit = event.deltaMode === 1 ? 16 : 1;
      if (event.ctrlKey || event.metaKey) {
        zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * unit * 0.0024));
        return;
      }
      const current = cameraRef.current;
      userAdjustedRef.current = true;
      commitCamera({
        ...current,
        x: current.x - (event.shiftKey ? event.deltaY * unit : event.deltaX * unit),
        y: current.y - (event.shiftKey ? 0 : event.deltaY * unit),
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [commitCamera, holdHudAside, releaseHud, zoomAt]);

  useEffect(() => {
    if (selectedKey === null && selectedProjectKey === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea")) return;
      setSelectedKey(null);
      setSelectedProjectKey(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedKey, selectedProjectKey]);

  const endDrag = useCallback(() => {
    dragCleanupRef.current?.();
    dragCleanupRef.current = null;
    dragStateRef.current = null;
    setDraggingKey(null);
    setPanning(false);
    releaseHud(450);
  }, [releaseHud]);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || dragStateRef.current) return;
      const target = event.target as HTMLElement;
      if (target.closest("button")) return;
      setHintHidden(true);
      const nodeElement = target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      const node = key ? (modelRef.current?.nodeByKey.get(key) ?? null) : null;
      const mode: CanvasDragState["mode"] = node ? "node" : "pan";
      const startCamera = cameraRef.current;
      const dragState: CanvasDragState = {
        mode,
        pointerId: event.pointerId,
        ...(node ? { key: node.key } : {}),
        startClientX: event.clientX,
        startClientY: event.clientY,
        startX: node ? node.x : startCamera.x,
        startY: node ? node.y : startCamera.y,
        moved: false,
      };
      dragStateRef.current = dragState;
      if (node) setDraggingKey(node.key);
      else setPanning(true);

      const onPointerMove = (moveEvent: PointerEvent) => {
        const current = dragStateRef.current;
        if (!current || current.pointerId !== moveEvent.pointerId) return;
        const deltaX = moveEvent.clientX - current.startClientX;
        const deltaY = moveEvent.clientY - current.startClientY;
        if (!current.moved && Math.hypot(deltaX, deltaY) < CANVAS_NODE_DRAG_THRESHOLD_PX) return;
        current.moved = true;
        holdHudAside();
        if (current.mode === "pan") {
          userAdjustedRef.current = true;
          commitCamera({
            ...cameraRef.current,
            x: current.startX + deltaX,
            y: current.startY + deltaY,
          });
          return;
        }
        const keyToMove = current.key;
        if (!keyToMove) return;
        const scale = cameraRef.current.k;
        const nextPoint = {
          x: current.startX + deltaX / scale,
          y: current.startY + deltaY / scale,
        };
        setPositions((previous) => {
          const next = { ...previous, [keyToMove]: nextPoint };
          positionsRef.current = next;
          return next;
        });
      };

      const finish = (pointerId: number) => {
        const current = dragStateRef.current;
        if (!current || current.pointerId !== pointerId) return;
        const moved = current.moved;
        const currentNodeKey = current.key;
        const currentMode = current.mode;
        endDrag();
        if (moved) return;
        if (currentMode === "pan") {
          setSelectedKey(null);
          setSelectedProjectKey(null);
          return;
        }
        if (!currentNodeKey) return;
        const clickedNode = modelRef.current?.nodeByKey.get(currentNodeKey);
        if (clickedNode) activateNode(clickedNode);
      };

      const onPointerUp = (upEvent: PointerEvent) => finish(upEvent.pointerId);
      const onPointerCancel = (cancelEvent: PointerEvent) => finish(cancelEvent.pointerId);
      const onBlur = () => endDrag();
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerCancel);
      window.addEventListener("blur", onBlur);
      dragCleanupRef.current = () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
        window.removeEventListener("blur", onBlur);
      };
    },
    [activateNode, commitCamera, endDrag, holdHudAside],
  );

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (target.closest("button")) return;
      const nodeElement = target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      if (!key) return;
      const node = modelRef.current?.nodeByKey.get(key);
      if (!node || node.kind === "task" || node.kind === "root") return;
      event.preventDefault();
      setSelectedKey(node.key);
      setSelectedProjectKey(node.key);
      toggleCollapsed(node.key);
    },
    [toggleCollapsed],
  );

  const handleNodeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activateNode(node);
    },
    [activateNode],
  );

  const zoomFromCenter = useCallback(
    (factor: number) => {
      const element = containerRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      setHintHidden(true);
      zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
    },
    [zoomAt],
  );

  const tidyLayout = useCallback(() => {
    positionsRef.current = {};
    setPositions({});
    userAdjustedRef.current = false;
    setHintHidden(true);
    // Wait for the layout-only model to commit before fitting its bounds.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => fitViewRef.current());
    });
  }, []);

  const rootLabel = intl.formatMessage({ id: "project.canvasAllProjects" });
  const countText = (baseId: string, oneId: string, count: number) =>
    intl.formatMessage({ id: count === 1 ? oneId : baseId }, { count: String(count) });
  const summary = `${countText(
    "project.canvasProjectCount",
    "project.canvasProjectCountOne",
    model.projects.length,
  )} · ${countText("project.canvasChatCount", "project.canvasChatCountOne", model.totalTaskCount)}`;
  const chatCountLabel = (count: number) =>
    countText("project.canvasChatCount", "project.canvasChatCountOne", count);
  const untitledLabel = intl.formatMessage({ id: "taskList.untitled" });
  const fitLabel = intl.formatMessage({ id: "project.canvasFit" });
  const tidyLabel = intl.formatMessage({ id: "project.canvasTidy" });
  const zoomInLabel = intl.formatMessage({ id: "project.canvasZoomIn" });
  const zoomOutLabel = intl.formatMessage({ id: "project.canvasZoomOut" });

  const nodeStyle = (node: CanvasNode): CSSProperties => ({
    width: node.width,
    height: node.height,
    transform: `translate(${node.x}px, ${node.y}px)`,
  });

  const renderTask = (node: CanvasTaskNode, projectKeyValue: string) => {
    const active = isTaskActive(node.task);
    const dim = Boolean(selectedProjectKey && selectedProjectKey !== projectKeyValue);
    const title = node.task.title.trim() || untitledLabel;
    return (
      <div
        key={node.key}
        className={cn(
          "fungu-canvas-node fungu-canvas-node--task",
          node.status === "running" && "is-running",
          node.status === "attention" && "is-attention",
          node.status === "error" && "is-error",
          selectedKey === node.key && "is-selected",
          active && "is-active",
          dim && "is-dim",
          draggingKey === node.key && "is-dragging",
        )}
        data-canvas-node-key={node.key}
        data-testid={`fungu-canvas-task-${node.task.taskId}`}
        style={nodeStyle(node)}
        role="button"
        tabIndex={0}
        aria-current={active ? "true" : undefined}
        aria-label={title}
        title={title}
        onKeyDown={(event) => handleNodeKeyDown(event, node)}
      >
        {node.status === "running" ? (
          <span className="fungu-canvas-status is-running" aria-hidden="true" />
        ) : null}
        {node.status === "attention" || node.status === "error" ? (
          <span className="fungu-canvas-status is-attention" aria-hidden="true" />
        ) : null}
        <span className="fungu-canvas-node-title">{title}</span>
        {node.unread && !active ? (
          <span className="fungu-canvas-unread" aria-hidden="true" />
        ) : null}
      </div>
    );
  };

  const renderProject = (node: CanvasProjectNode) => {
    const name =
      node.kind === "unassigned"
        ? intl.formatMessage({ id: "project.canvasNoProject" })
        : node.name;
    const countLabel = chatCountLabel(node.totalTaskCount);
    const newChatLabel = intl.formatMessage({ id: "project.canvasNewChat" });
    const toggleLabel = intl.formatMessage({
      id: collapsed.has(node.key) ? "project.canvasExpand" : "project.canvasCollapse",
    });
    const dim = Boolean(selectedProjectKey && selectedProjectKey !== node.key);
    return (
      <div
        key={node.key}
        className={cn(
          "fungu-canvas-node",
          node.kind === "unassigned"
            ? "fungu-canvas-node--unassigned"
            : "fungu-canvas-node--project",
          selectedKey === node.key && "is-selected",
          dim && "is-dim",
          draggingKey === node.key && "is-dragging",
        )}
        data-canvas-node-key={node.key}
        data-testid={`fungu-canvas-project-${
          node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
        }`}
        style={nodeStyle(node)}
        role="button"
        tabIndex={0}
        aria-label={`${name}, ${countLabel}`}
        title={name}
        onKeyDown={(event) => handleNodeKeyDown(event, node)}
      >
        <span className="fungu-canvas-node-title">{name}</span>
        {node.hasAttention || node.hasRunning ? (
          <span
            className={cn("fungu-canvas-status", node.hasAttention ? "is-attention" : "is-running")}
            aria-hidden="true"
          />
        ) : null}
        {/* Fungu: node project/unassigned bisa langsung membuat chat baru; tombol muncul saat hover atau terpilih. */}
        {onCreateTaskInProject ? (
          <button
            type="button"
            className="fungu-canvas-create"
            data-testid={`fungu-canvas-create-${
              node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
            }`}
            aria-label={`${newChatLabel} · ${name}`}
            title={`${newChatLabel} · ${name}`}
            onClick={(event) => {
              event.stopPropagation();
              onCreateTaskInProject(node.project);
            }}
          >
            <Plus aria-hidden="true" />
          </button>
        ) : null}
        {node.totalTaskCount > 0 ? (
          <button
            type="button"
            className={cn("fungu-canvas-count", collapsed.has(node.key) && "is-collapsed")}
            data-testid={`fungu-canvas-toggle-${
              node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
            }`}
            aria-label={`${countLabel}, ${toggleLabel}`}
            title={`${countLabel} · ${toggleLabel}`}
            onClick={(event) => {
              event.stopPropagation();
              toggleCollapsed(node.key);
            }}
          >
            <span>{node.totalTaskCount}</span>
            <ChevronDown className="fungu-canvas-chevron" aria-hidden="true" />
          </button>
        ) : (
          <span className="fungu-canvas-count is-static" aria-label={countLabel}>
            0
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={cn("fungu-canvas", panning && "is-panning")}
      data-testid="fungu-canvas"
      onPointerDown={handlePointerDown}
      onDoubleClick={handleDoubleClick}
    >
      <div
        className="fungu-canvas-dots"
        aria-hidden="true"
        style={{
          backgroundSize: `${CANVAS_DOT_SIZE_PX * camera.k}px ${CANVAS_DOT_SIZE_PX * camera.k}px`,
          backgroundPosition: `${camera.x}px ${camera.y}px`,
        }}
      />
      <CanvasHud
        view={view}
        onViewChange={onViewChange}
        hidden={hudHidden}
        onCreateTask={onCreateTask}
        onCreateProject={onCreateProject}
        onOpenCommandCenter={onOpenCommandCenter}
        onOpenFocus={onOpenFocus}
        onOpenSettings={onOpenSettings}
        onOpenAutomations={onOpenAutomations}
        onOpenPluginStore={onOpenPluginStore}
      />
      <div
        className="fungu-canvas-scene"
        style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.k})` }}
      >
        <svg className="fungu-canvas-edges" aria-hidden="true">
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="8.4"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
              markerUnits="userSpaceOnUse"
            >
              <path d="M0,0.6 L9,5 L0,9.4 Z" fill="var(--fungu-canvas-edge-arrow)" />
            </marker>
          </defs>
          {model.projects.map((project) => {
            const dim = Boolean(selectedProjectKey && selectedProjectKey !== project.key);
            return (
              <Fragment key={`edges-${project.key}`}>
                <path
                  className={cn("fungu-canvas-edge", dim && "is-dim")}
                  d={canvasEdgePath(model.root, project)}
                  markerEnd={`url(#${markerId})`}
                />
                {project.tasks.map((task) => (
                  <path
                    key={`edge-${task.key}`}
                    className={cn("fungu-canvas-edge", dim && "is-dim")}
                    d={canvasEdgePath(project, task)}
                    markerEnd={`url(#${markerId})`}
                  />
                ))}
              </Fragment>
            );
          })}
        </svg>

        <div
          className={cn(
            "fungu-canvas-node fungu-canvas-node--root",
            selectedKey === model.root.key && "is-selected",
            draggingKey === model.root.key && "is-dragging",
          )}
          data-canvas-node-key={model.root.key}
          data-testid="fungu-canvas-root"
          style={nodeStyle(model.root)}
          role="button"
          tabIndex={0}
          aria-label={`${rootLabel}, ${summary}`}
          onKeyDown={(event) => handleNodeKeyDown(event, model.root)}
        >
          <span className="fungu-canvas-root-title">{rootLabel}</span>
          <span className="fungu-canvas-root-sub">{summary}</span>
        </div>

        {model.projects.map((project) => (
          <Fragment key={project.key}>
            {renderProject(project)}
            {project.tasks.map((task) => renderTask(task, project.key))}
          </Fragment>
        ))}
      </div>

      {model.projects.length === 0 ? (
        <div className="fungu-canvas-empty" data-testid="fungu-canvas-empty">
          {loading ? (
            <p>{intl.formatMessage({ id: "common.loading" })}</p>
          ) : (
            <>
              <p>{intl.formatMessage({ id: "project.focusEmpty" })}</p>
              <Button variant="outline" size="sm" onClick={onOpenFocus}>
                {intl.formatMessage({ id: "project.focusEmptyAction" })}
              </Button>
            </>
          )}
        </div>
      ) : null}

      {error ? (
        <p className="fungu-canvas-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className={cn("fungu-canvas-hint", hintHidden && "is-hidden")} aria-hidden={hintHidden}>
        {intl.formatMessage({ id: "project.canvasHint" })}
      </div>

      <div className="fungu-canvas-toolbar" data-testid="fungu-canvas-toolbar">
        <button
          type="button"
          aria-label={zoomOutLabel}
          title={zoomOutLabel}
          data-testid="fungu-canvas-zoom-out"
          onClick={() => zoomFromCenter(1 / 1.2)}
        >
          <Minus className="size-3.5" />
        </button>
        <span className="fungu-canvas-zoom">{Math.round(camera.k * 100)}%</span>
        <button
          type="button"
          aria-label={zoomInLabel}
          title={zoomInLabel}
          data-testid="fungu-canvas-zoom-in"
          onClick={() => zoomFromCenter(1.2)}
        >
          <Plus className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={fitLabel}
          title={fitLabel}
          data-testid="fungu-canvas-fit"
          onClick={fitView}
        >
          <Maximize2 className="size-3.5" />
        </button>
        <span className="fungu-canvas-toolbar-separator" aria-hidden="true" />
        <button
          type="button"
          aria-label={tidyLabel}
          title={tidyLabel}
          data-testid="fungu-canvas-tidy"
          onClick={tidyLayout}
        >
          <LayoutGrid className="size-3.5" />
        </button>
      </div>
    </div>
  );
});
