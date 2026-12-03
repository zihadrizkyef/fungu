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
import { LayoutGrid, Maximize2, Minus, Plus } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { formatWorktreeLabel } from "@/managed-worktrees/index.js";
import type {
  ProjectSidebarProps,
  ProjectSidebarView,
  ProjectTask,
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
  type CanvasSizes,
  type CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasTaskMenu } from "@/project-sidebar/canvas/canvas-node-menu.js";
import {
  CanvasProjectNodeView,
  CanvasResizeHandles,
  CanvasTaskNodeView,
  canvasNodeStyle,
} from "@/project-sidebar/canvas/canvas-nodes.js";
import {
  startCanvasPointerDrag,
  type CanvasResizeEdge,
} from "@/project-sidebar/canvas/canvas-pointer-drag.js";
import {
  readCanvasState,
  writeCanvasState,
  type CanvasCamera,
} from "@/project-sidebar/canvas/canvas-storage.js";
import { CanvasHud, useCanvasHudAutoHide } from "@/project-sidebar/canvas/CanvasHud.js";
import "@/project-sidebar/canvas/canvas.css";

const CANVAS_ZOOM_MIN = 0.2;
const CANVAS_ZOOM_MAX = 2;
/** Kecepatan zoom pinch trackpad; Chromium melaporkan pinch sebagai Ctrl+roda. */
const CANVAS_ZOOM_RATE_PINCH = 0.01;
/** Kecepatan zoom roda mouse (Ctrl+roda); langkah per klik lebih kasar. */
const CANVAS_ZOOM_RATE_WHEEL = 0.0024;
const CANVAS_VIEW_PADDING_PX = 28;
const CANVAS_DOT_SIZE_PX = 22;

/**
 * Tebak asal roda: roda mouse melapor delta bulat besar tanpa deltaX (atau per baris),
 * trackpad/pinch melapor delta kecil atau pecahan. Sumbernya aturan kanvas lama.
 */
function isMouseWheel(event: WheelEvent): boolean {
  if (event.deltaMode !== 0) return true;
  return event.deltaX === 0 && Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 50;
}
const CANVAS_HINT_VISIBLE_MS = 9000;
const CANVAS_SAVE_DEBOUNCE_MS = 300;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface CanvasViewProps {
  tree: ProjectTree;
  projects: readonly VirtualProject[];
  /**
   * Kunci penyimpanan tata letak kanvas. Scope-nya panel proyek (Host), bukan workspace
   * aktif — lihat `canvas-storage.ts`. Berubah hanya saat panel berpindah Host.
   */
  storageScope: string;
  /** Kunci per-workspace versi lama; tata letak dipindahkan sekali bila scope belum ada. */
  legacyStorageKeys?: readonly string[];
  loading?: boolean;
  error?: string | null;
  /**
   * Workspace yang sedang dibuka jendela ini (`workspaceIdentity` atau `workspacePath`).
   * Kanvas menampilkan semua project se-Host, tetapi hanya satu chat yang benar-benar
   * terbuka di area kanan: chat aktif milik workspace ini (docs/fungu/kanvas.md).
   */
  activeWorkspaceKey: string;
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
  /** Fungu: Selesai di menu node = keluar dari daftar fokus (bukan arsip), dengan Urungkan. */
  onSetTaskFocused?: (task: ProjectTask, focused: boolean) => void;
  /** Fungu: Arsipkan di menu node memakai refresh direktori yang sama dengan baris sidebar. */
  refreshTasks?: () => Promise<void>;
  /** Fungu: Unfocus project di menu klik kanan node project (keluar dari daftar fokus). */
  onSetProjectFocused?: (project: VirtualProject, focused: boolean) => void;
}

/**
 * Fungu canvas view (docs/fungu/kanvas.md).
 *
 * Reads the focus-filtered sidebar tree; writes only renderer-local layout state
 * (drag positions, collapsed projects, camera). Opening a chat uses the same
 * navigation path as a task row. No DB, protocol, or Host change. Layout is keyed
 * by the project-panel scope (`storageScope`), not the active workspace tab, so
 * opening a project chat (which switches tabs) does not re-fit the camera.
 */
export const CanvasView = memo(function CanvasView({
  tree,
  projects,
  storageScope,
  legacyStorageKeys,
  activeWorkspaceKey,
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
  onSetTaskFocused,
  refreshTasks,
  onSetProjectFocused,
}: CanvasViewProps) {
  const { intl } = useZCodeIntl();
  const [initialState] = useState(() => readCanvasState(storageScope, legacyStorageKeys));
  const [positions, setPositions] = useState<CanvasPositions>(initialState.positions);
  const [sizes, setSizes] = useState<CanvasSizes>(initialState.sizes);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(initialState.collapsed));
  const [camera, setCamera] = useState<CanvasCamera>(initialState.camera ?? { x: 0, y: 0, k: 1 });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedProjectKey, setSelectedProjectKey] = useState<string | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [resizingKey, setResizingKey] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  // Scene memakai will-change hanya selama pan/zoom; lihat catatan di canvas.css.
  const [sceneMoving, setSceneMoving] = useState(false);
  const [rasterTick, setRasterTick] = useState(0);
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
  const sizesRef = useRef(sizes);
  const collapsedRef = useRef(collapsed);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const markerId = `fungu-canvas-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const model = useMemo(
    () => buildCanvasModel(tree, projects, collapsed, positions, sizes),
    [tree, projects, collapsed, positions, sizes],
  );
  modelRef.current = model;

  // `activeTaskId` disimpan per workspace, jadi membaca semua workspace membuat beberapa
  // chat solid sekaligus padahal hanya satu yang terbuka di area kanan (keluhan 2026-12-02).
  // Kanvas menandai chat aktif workspace ini saja; pilihan (is-selected) tetap satu.
  const activeTaskId = useZCodeSessionStore(
    (state) => state.workspaces[activeWorkspaceKey]?.activeTaskId ?? null,
  );
  const isTaskActive = useCallback(
    (task: CanvasTaskNode["task"]) => {
      if (!activeTaskId || task.taskId !== activeTaskId) return false;
      const workspaceKeyValue = task.workspaceIdentity?.trim() || task.workspacePath;
      return workspaceKeyValue === activeWorkspaceKey;
    },
    [activeTaskId, activeWorkspaceKey],
  );

  const commitCamera = useCallback((next: CanvasCamera) => {
    cameraRef.current = next;
    setCamera(next);
  }, []);

  const sceneMoveTimerRef = useRef<number | null>(null);
  /*
   * Menandai scene sedang bergerak (pan/zoom): will-change dipasang supaya interaksi tetap
   * halus, lalu dilepas setelah jeda. Saat lepas, rasterTick berganti untuk memaksa repaint
   * layer scene, sehingga Chromium meraster ulang pada skala zoom terbaru (tanpa ini teks
   * tetap buram sampai ada hover/repaint lain — keluhan 2026-12-03).
   */
  const markSceneMoving = useCallback(() => {
    setSceneMoving(true);
    if (sceneMoveTimerRef.current !== null) window.clearTimeout(sceneMoveTimerRef.current);
    sceneMoveTimerRef.current = window.setTimeout(() => {
      sceneMoveTimerRef.current = null;
      setSceneMoving(false);
      setRasterTick((tick) => (tick + 1) % 2);
    }, 180);
  }, []);

  useEffect(
    () => () => {
      if (sceneMoveTimerRef.current !== null) window.clearTimeout(sceneMoveTimerRef.current);
    },
    [],
  );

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
    markSceneMoving();
  }, [commitCamera, markSceneMoving]);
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
    sizesRef.current = sizes;
  }, [sizes]);
  useEffect(() => {
    collapsedRef.current = collapsed;
  }, [collapsed]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeCanvasState(storageScope, {
        positions: positionsRef.current,
        sizes: sizesRef.current,
        collapsed: Array.from(collapsedRef.current),
        camera: cameraRef.current,
      });
    }, CANVAS_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [camera, collapsed, positions, sizes, storageScope]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      writeCanvasState(storageScope, {
        positions: positionsRef.current,
        sizes: sizesRef.current,
        collapsed: Array.from(collapsedRef.current),
        camera: cameraRef.current,
      });
    };
  }, [storageScope]);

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

  const handleMenuOpen = useCallback((node: CanvasTaskNode) => {
    setSelectedKey(node.key);
    setSelectedProjectKey(null);
  }, []);
  const {
    openMenu,
    openProjectMenu,
    openBackgroundMenu,
    closeMenu,
    menuElement,
    renameElement,
  } = useCanvasTaskMenu({
    containerRef,
    nodeByKey: model.nodeByKey,
    onMenuOpen: handleMenuOpen,
    onSetTaskFocused,
    refreshTasks,
    onSetProjectFocused,
    onOpenFocus,
    onCreateProject,
  });

  // Klik kanan di kanvas (docs/fungu/kanvas.md): node project -> menu project; node chat
  // ditangani handler node sendiri (stopPropagation); latar, node akar, dan "Tanpa proyek"
  // -> menu latar. Kontrol HUD/toolbar dan menu yang sudah terbuka dibiarkan memakai default.
  const handleContextMenu = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (
        target.closest(
          "button, input, textarea, [data-canvas-menu], .fungu-canvas-hud, .fungu-canvas-toolbar",
        )
      ) {
        return;
      }
      const nodeElement = target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      const node = key ? (modelRef.current?.nodeByKey.get(key) ?? null) : null;
      if (node?.kind === "task") return;
      event.preventDefault();
      if (node?.kind === "project") {
        openProjectMenu(event, node);
        return;
      }
      openBackgroundMenu(event);
    },
    [openBackgroundMenu, openProjectMenu],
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
      markSceneMoving();
    },
    [commitCamera, markSceneMoving],
  );

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setHintHidden(true);
      holdHudAside();
      releaseHud(650);
      closeMenu();
      markSceneMoving();
      const unit = event.deltaMode === 1 ? 16 : 1;
      if (event.ctrlKey || event.metaKey) {
        const rate = isMouseWheel(event) ? CANVAS_ZOOM_RATE_WHEEL : CANVAS_ZOOM_RATE_PINCH;
        zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * unit * rate));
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
  }, [closeMenu, commitCamera, holdHudAside, markSceneMoving, releaseHud, zoomAt]);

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
    setDraggingKey(null);
    setResizingKey(null);
    setPanning(false);
    releaseHud(450);
  }, [releaseHud]);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || dragCleanupRef.current) return;
      const target = event.target as HTMLElement;
      if (target.closest("button")) return;
      setHintHidden(true);
      closeMenu();
      const nodeElement = target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      const node = key ? (modelRef.current?.nodeByKey.get(key) ?? null) : null;
      // Handel tepi node memulai resize, bukan geser node (docs/fungu/kanvas.md).
      const resizeHandle = target.closest<HTMLElement>("[data-canvas-resize]");
      const resizeEdge =
        (resizeHandle?.dataset.canvasResize as CanvasResizeEdge | undefined) ?? null;
      dragCleanupRef.current = startCanvasPointerDrag(
        { event, node, resizeEdge },
        {
          getCamera: () => cameraRef.current,
          onStart: (mode, startKey) => {
            if (mode === "resize" && startKey) setResizingKey(startKey);
            else if (mode === "node" && startKey) setDraggingKey(startKey);
            else setPanning(true);
          },
          onThresholdCrossed: holdHudAside,
          onPanTo: (point) => {
            userAdjustedRef.current = true;
            commitCamera({ ...cameraRef.current, x: point.x, y: point.y });
          },
          onNodeMove: (moveKey, point) => {
            setPositions((previous) => {
              const next = { ...previous, [moveKey]: point };
              positionsRef.current = next;
              return next;
            });
          },
          onNodeResize: (resizeKey, size, position) => {
            setSizes((previous) => {
              const next = { ...previous, [resizeKey]: size };
              sizesRef.current = next;
              return next;
            });
            if (!position) return;
            setPositions((previous) => {
              const next = { ...previous, [resizeKey]: position };
              positionsRef.current = next;
              return next;
            });
          },
          onEnd: endDrag,
          onClick: (mode, clickKey) => {
            if (mode === "pan") {
              setSelectedKey(null);
              setSelectedProjectKey(null);
              return;
            }
            if (!clickKey) return;
            const clickedNode = modelRef.current?.nodeByKey.get(clickKey);
            if (clickedNode) activateNode(clickedNode);
          },
        },
      );
    },
    [activateNode, closeMenu, commitCamera, endDrag, holdHudAside],
  );

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (target.closest("button")) return;
      // Klik ganda di handel tepi hanya resize; jangan melipat project.
      if (target.closest("[data-canvas-resize]")) return;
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
      // Tombol di dalam node (pill lipat, +) punya aksi sendiri; jangan ikut membuka node.
      if (event.target !== event.currentTarget) return;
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
    sizesRef.current = {};
    setPositions({});
    setSizes({});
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
  const worktreeAriaLabel = intl.formatMessage({ id: "taskList.managedWorktreeLabel" });

  const renderTask = (node: CanvasTaskNode, projectKeyValue: string) => {
    // Satu-satunya penanda "terpilih": sesi yang sedang aktif di chat room. Saat chat room
    // menampilkan draf (belum ada sesi), tidak ada node yang menyala (docs/fungu/kanvas.md).
    const active = isTaskActive(node.task);
    const dim = Boolean(selectedProjectKey && selectedProjectKey !== projectKeyValue);
    return (
      <CanvasTaskNodeView
        node={node}
        active={active}
        dim={dim}
        selected={selectedKey === node.key}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        title={node.task.title.trim() || untitledLabel}
        worktreeLabel={formatWorktreeLabel(intl, node.task.worktreeRoot)}
        worktreeAriaLabel={worktreeAriaLabel}
        onKeyDown={handleNodeKeyDown}
        onContextMenu={openMenu}
      />
    );
  };

  const renderProject = (node: CanvasProjectNode) => {
    const name =
      node.kind === "unassigned"
        ? intl.formatMessage({ id: "project.canvasNoProject" })
        : node.name;
    return (
      <CanvasProjectNodeView
        node={node}
        name={name}
        countLabel={chatCountLabel(node.totalTaskCount)}
        newChatLabel={intl.formatMessage({ id: "project.canvasNewChat" })}
        toggleLabel={intl.formatMessage({
          id: collapsed.has(node.key) ? "project.canvasExpand" : "project.canvasCollapse",
        })}
        selected={selectedKey === node.key}
        dim={Boolean(selectedProjectKey && selectedProjectKey !== node.key)}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        collapsed={collapsed.has(node.key)}
        onKeyDown={handleNodeKeyDown}
        {...(onCreateTaskInProject
          ? {
              onCreateChat: (projectNode: CanvasProjectNode) =>
                onCreateTaskInProject(projectNode.project),
            }
          : {})}
        onToggleCollapse={(projectNode) => toggleCollapsed(projectNode.key)}
      />
    );
  };

  return (
    <div
      ref={containerRef}
      className={cn("fungu-canvas", panning && "is-panning")}
      data-testid="fungu-canvas"
      onPointerDown={handlePointerDown}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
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
        className={cn(
          "fungu-canvas-scene",
          (panning || sceneMoving) && "is-moving",
          rasterTick === 0 ? "is-reraster-a" : "is-reraster-b",
        )}
        style={
          {
            transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.k})`,
            // Fungu: zoom kamera untuk CSS agar titik mengetik di node berjalan membesar saat zoom-out.
            "--fungu-canvas-k": camera.k,
          } as CSSProperties
        }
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
            resizingKey === model.root.key && "is-resizing",
          )}
          data-canvas-node-key={model.root.key}
          data-testid="fungu-canvas-root"
          style={canvasNodeStyle(model.root)}
          role="button"
          tabIndex={0}
          aria-label={`${rootLabel}, ${summary}`}
          onKeyDown={(event) => handleNodeKeyDown(event, model.root)}
        >
          <span className="fungu-canvas-root-title">{rootLabel}</span>
          <span className="fungu-canvas-root-sub">{summary}</span>
          <CanvasResizeHandles />
        </div>

        {model.projects.map((project) => (
          <Fragment key={project.key}>
            {renderProject(project)}
            {project.tasks.map((task) => renderTask(task, project.key))}
          </Fragment>
        ))}
      </div>

      {menuElement}
      {renameElement}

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
