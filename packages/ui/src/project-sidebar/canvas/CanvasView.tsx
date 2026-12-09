import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import { useCanvasNoteActions } from "@/project-sidebar/canvas/canvas-note-actions.js";
import {
  buildCanvasModel,
  canvasBounds,
  canvasDraftGroupKey,
  type CanvasDraftNode,
  type CanvasNode,
  type CanvasPositions,
  type CanvasProjectNode,
  type CanvasSizes,
  type CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import { CanvasScene, CanvasToolbar } from "@/project-sidebar/canvas/canvas-scene.js";
import { useCanvasTaskMenu } from "@/project-sidebar/canvas/canvas-node-menu.js";
import {
  cameraForBounds,
  draftCardBounds,
  placeDraftCard,
  readCanvasReservedRightPx,
} from "@/project-sidebar/canvas/canvas-fit.js";
import { CanvasDraftReadCard } from "@/project-sidebar/canvas/canvas-draft-read-card.js";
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
import type { PromptDraft } from "@/store/promptDraftStore.js";

import {
  CANVAS_DOT_SIZE_PX,
  CANVAS_HINT_VISIBLE_MS,
  CANVAS_SAVE_DEBOUNCE_MS,
  CANVAS_ZOOM_MAX,
  CANVAS_ZOOM_MIN,
  CANVAS_ZOOM_RATE_PINCH,
  CANVAS_ZOOM_RATE_WHEEL,
  clamp,
  isMouseWheel,
  type CanvasViewProps,
} from "@/project-sidebar/canvas/canvas-view-config.js";

/** Stabil antar render agar useMemo model tidak dibangun ulang saat prop draf tidak diberikan. */
const NO_PROMPT_DRAFTS: readonly PromptDraft[] = [];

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
  laterTaskKeys,
  onSetTaskLater,
  refreshTasks,
  onSetProjectFocused,
  laterProjectKeys,
  onSetProjectLater,
  chatPanelHidden = false,
  promptDrafts = NO_PROMPT_DRAFTS,
  runDraft,
  deleteDraft,
}: CanvasViewProps) {
  const { intl } = useZCodeIntl();
  const [initialState] = useState(() => readCanvasState(storageScope, legacyStorageKeys));
  const [positions, setPositions] = useState<CanvasPositions>(initialState.positions);
  const [sizes, setSizes] = useState<CanvasSizes>(initialState.sizes);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(initialState.collapsed));
  const [camera, setCamera] = useState<CanvasCamera>(initialState.camera ?? { x: 0, y: 0, k: 1 });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedProjectKey, setSelectedProjectKey] = useState<string | null>(null);
  // Flow A: node draf yang kartu bacanya sedang terbuka (null = tidak ada). Klik node draf
  // hanya membuka kartu, bukan menjalankan draf (docs/fungu/draft-prompt.md §2).
  const [readDraftKey, setReadDraftKey] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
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
  // Node yang harus menerima fokus lagi setelah kartu baca ditutup (aksesibilitas keyboard).
  const restoreDraftFocusRef = useRef<string | null>(null);
  const markerId = `fungu-canvas-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  // Seret/resize catatan menulis geometri ke store catatan; peta tata letak kanvas tidak ikut.
  const updateNoteGeometry = useCanvasNoteStore((state) => state.updateGeometry);

  // `activeTaskId` disimpan per workspace, jadi membaca semua workspace membuat beberapa
  // chat solid sekaligus padahal hanya satu yang terbuka di area kanan (keluhan 2026-12-02).
  // Kanvas menandai chat aktif workspace ini saja; pilihan (is-selected) tetap satu.
  const activeTaskId = useZCodeSessionStore(
    (state) => state.workspaces[activeWorkspaceKey]?.activeTaskId ?? null,
  );
  const isTaskActive = useCallback(
    (task: CanvasTaskNode["task"]) => {
      // Fungu: panel chat yang disembunyikan berarti tidak ada chat yang terbuka di area kanan,
      // jadi tidak ada node yang menyala (docs/fungu/kanvas.md).
      if (chatPanelHidden) return false;
      if (!activeTaskId || task.taskId !== activeTaskId) return false;
      const workspaceKeyValue = task.workspaceIdentity?.trim() || task.workspacePath;
      return workspaceKeyValue === activeWorkspaceKey;
    },
    [activeTaskId, activeWorkspaceKey, chatPanelHidden],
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

  // Fungu: catatan kanvas (docs/fungu/catatan-kanvas.md). Scope kanvas = Host, nilai yang sama
  // dengan kunci tata letak; kanvas hanya menampilkan catatan milik scope ini.
  const markUserAdjusted = useCallback(() => {
    userAdjustedRef.current = true;
  }, []);
  const {
    notes,
    editingNoteId,
    clearEditingNote,
    createNote,
    startNoteEdit,
    commitNoteEdit,
    deleteNote,
  } = useCanvasNoteActions({
    storageScope,
    containerRef,
    cameraRef,
    commitCamera,
    markUserAdjusted,
    markSceneMoving,
    collapsedRef,
    setCollapsed,
    setSelectedKey,
    setSelectedProjectKey,
  });

  const model = useMemo(
    () =>
      buildCanvasModel(tree, projects, collapsed, positions, sizes, promptDrafts, notes),
    [tree, projects, collapsed, positions, sizes, promptDrafts, notes],
  );
  modelRef.current = model;

  const fitView = useCallback(() => {
    const element = containerRef.current;
    if (!element) return;
    // 用 modelRef 读取最新模型，使 fitView 标识稳定：父级每次渲染都会传入新的 projects
    // 数组，model 随之重建；若依赖 model，fitView 每次渲染都换新引用，下面的初始化
    // effect 就会反复执行。
    const currentModel = modelRef.current;
    if (!currentModel) return;
    const next = cameraForBounds(element, canvasBounds(currentModel));
    if (!next) return;
    userAdjustedRef.current = false;
    commitCamera(next);
    markSceneMoving();
  }, [commitCamera, markSceneMoving]);
  fitViewRef.current = fitView;

  /**
   * Flow A: kamera memuat node draf (opsional beserta kartu bacanya) sambil menyisihkan lebar
   * panel chat di kanan. Panel tidak ditutup (Keputusan 7); pada jendela sempit zoom yang
   * mengecil, bukan panel yang hilang.
   */
  const focusDraftNode = useCallback(
    (node: CanvasDraftNode, includeCard: boolean) => {
      const element = containerRef.current;
      if (!element) return;
      const next = cameraForBounds(
        element,
        includeCard ? draftCardBounds(node) : node,
        readCanvasReservedRightPx(element),
      );
      if (!next) return;
      userAdjustedRef.current = true;
      commitCamera(next);
      markSceneMoving();
    },
    [commitCamera, markSceneMoving],
  );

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
    const measure = () =>
      setViewportSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(() => {
      measure();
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
    // Fungu: menutup panel chat melepas pilihan node di kanvas, sehingga tampilan menjadi
    // kanvas penuh tanpa node tersorot (docs/fungu/kanvas.md).
    if (!chatPanelHidden) return;
    setSelectedKey(null);
    setSelectedProjectKey(null);
  }, [chatPanelHidden]);

  useEffect(() => {
    if (selectedProjectKey && !model.nodeByKey.has(selectedProjectKey)) {
      setSelectedProjectKey(null);
    }
    if (selectedKey && !model.nodeByKey.has(selectedKey)) {
      setSelectedKey(null);
    }
    // Draf bisa hilang dari kanvas (dihapus/Urungkan di tempat lain, project tidak fokus):
    // kartu harus ikut tutup tanpa menyisakan fokus ke node yang sudah tidak ada.
    if (readDraftKey && !model.nodeByKey.has(readDraftKey)) {
      restoreDraftFocusRef.current = null;
      setReadDraftKey(null);
    }
    // Catatan yang disembunyikan (project lepas fokus/dilipat) atau dihapus harus keluar dari mode edit.
    if (editingNoteId && !model.nodeByKey.has(`note:${editingNoteId}`)) {
      clearEditingNote();
    }
  }, [clearEditingNote, editingNoteId, model.nodeByKey, readDraftKey, selectedKey, selectedProjectKey]);

  const readingDraftNode = useMemo(
    () => (readDraftKey ? (model.drafts.find((node) => node.key === readDraftKey) ?? null) : null),
    [model.drafts, readDraftKey],
  );

  /** Tutup kartu baca; `restoreFocus` mengembalikan fokus ke node draf setelah render. */
  const closeReadCard = useCallback(
    (restoreFocus = true) => {
      if (!readDraftKey) return;
      if (restoreFocus) {
        restoreDraftFocusRef.current = readDraftKey;
        // Penutupan oleh pengguna: kamera kembali ke fit node saja (§2). Navigasi lain
        // (Jalankan/Hapus/buka chat) tidak menggeser kamera.
        const node = modelRef.current?.nodeByKey.get(readDraftKey);
        if (node?.kind === "draft") focusDraftNode(node, false);
      }
      setReadDraftKey(null);
    },
    [focusDraftNode, readDraftKey],
  );

  // Fokus kembali ke node draf setelah kartu ditutup (Keputusan flow A §2: keyboard).
  useEffect(() => {
    if (readDraftKey !== null) return;
    const key = restoreDraftFocusRef.current;
    if (!key) return;
    restoreDraftFocusRef.current = null;
    const element = containerRef.current?.querySelector<HTMLElement>(
      `[data-canvas-node-key="${CSS.escape(key)}"]`,
    );
    element?.focus({ preventScroll: true });
  }, [readDraftKey]);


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
        // Fungu: node chat tidak menyimpan selectedKey sendiri. Penanda solid-nya diturunkan dari
        // sesi aktif di chat room (`activeTaskId` workspace ini). Kalau selectedKey tetap diisi,
        // membuka draf lewat tombol + (yang mengosongkan activeTaskId) meninggalkan chat lama
        // solid padahal composer masih kosong (keluhan 2026-12-06). selectedKey hanya untuk sorot
        // node project; di sini justru harus dilepas.
        closeReadCard(false);
        setSelectedKey(null);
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
      // Flow A (docs/fungu/draft-prompt.md §2, Keputusan 6): klik/Enter pada draf membuka kartu
      // baca, bukan menjalankan. Klik node yang sama lagi menutupnya (toggle).
      if (node.kind === "draft") {
        setSelectedKey(null);
        setSelectedProjectKey(null);
        if (readDraftKey === node.key) {
          closeReadCard();
          return;
        }
        setReadDraftKey(node.key);
        focusDraftNode(node, true);
        return;
      }
      // Fungu: klik catatan hanya memilih; tidak membuka chat dan tidak mengubah panel kanan.
      if (node.kind === "note") {
        setSelectedProjectKey(null);
        setSelectedKey((current) => (current === node.key ? null : node.key));
        return;
      }
      closeReadCard(false);

      setSelectedProjectKey((current) => (current === node.key ? null : node.key));
      setSelectedKey((current) => (current === node.key ? null : node.key));
    },
    [closeReadCard, focusDraftNode, onSelectTask, readDraftKey],
  );

  // Menu klik kanan → Baca: buka kartu tanpa mengubah pilihan node project/chat.
  const openDraftCard = useCallback(
    (draft: PromptDraft) => {
      const key = `draft:${draft.id}`;
      const node = modelRef.current?.nodeByKey.get(key);
      setSelectedKey(null);
      setSelectedProjectKey(null);
      setReadDraftKey(key);
      if (node?.kind === "draft") focusDraftNode(node, true);
    },
    [focusDraftNode],
  );

  const {
    menu,
    openMenu,
    openDraftMenu,
    openNoteMenu,
    handleContextMenu,
    closeMenu,
    menuElement,
    renameElement,
  } = useCanvasTaskMenu({
    containerRef,
    nodeByKey: model.nodeByKey,
    getCamera: () => cameraRef.current,
    onSetTaskFocused,
    laterTaskKeys,
    onSetTaskLater,
    refreshTasks,
    onSetProjectFocused,
    laterProjectKeys,
    onSetProjectLater,
    onOpenFocus,
    onCreateProject,
    onReadDraft: openDraftCard,
    onRunDraft: runDraft,
    onDeleteDraft: deleteDraft,
    onCreateNote: (world) => createNote(null, world),
    onCreateNoteInProject: (node) => createNote(node),
    onStartNoteEdit: startNoteEdit,
    onDeleteNote: deleteNote,
  });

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
      // Kartu baca draf punya teks yang harus bisa digulir; roda di atas kartu bukan zoom/pan.
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-canvas-readcard]")) return;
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
    if (selectedKey === null && selectedProjectKey === null && readDraftKey === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea")) return;
      // Esc menutup kartu baca lebih dulu dan mengembalikan fokus ke node draf.
      if (readDraftKey !== null) {
        closeReadCard();
        return;
      }
      setSelectedKey(null);
      setSelectedProjectKey(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeReadCard, readDraftKey, selectedKey, selectedProjectKey]);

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
      // Tombol node punya aksi sendiri; textarea catatan harus menerima klik/seleksi teks.
      if (target.closest("button, input, textarea")) return;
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
            // Fungu: posisi catatan dimiliki store catatan, bukan peta tata letak kanvas, supaya
            // Rapikan tidak ikut memindahkannya (docs/fungu/catatan-kanvas.md §Penyimpanan).
            if (moveKey.startsWith("note:")) {
              updateNoteGeometry(moveKey.slice("note:".length), point);
              return;
            }
            setPositions((previous) => {
              const next = { ...previous, [moveKey]: point };
              positionsRef.current = next;
              return next;
            });
          },
          onNodeResize: (resizeKey, size, position) => {
            if (resizeKey.startsWith("note:")) {
              updateNoteGeometry(resizeKey.slice("note:".length), {
                width: size.width,
                height: size.height,
                ...position,
              });
              return;
            }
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
              // Klik latar kanvas menutup kartu baca (flow A) sekaligus melepas sorotan node.
              closeReadCard();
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
    [activateNode, closeMenu, closeReadCard, commitCamera, endDrag, holdHudAside, updateNoteGeometry],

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
      if (!node || node.kind === "task" || node.kind === "draft") return;
      event.preventDefault();
      // Fungu: klik ganda catatan = edit inline (docs/fungu/catatan-kanvas.md).
      if (node.kind === "note") {
        startNoteEdit(node.note);
        return;
      }
      setSelectedKey(node.key);
      setSelectedProjectKey(node.key);
      toggleCollapsed(node.key);
    },
    [startNoteEdit, toggleCollapsed],
  );

  const handleNodeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode) => {
      // Tombol di dalam node (pill lipat, +) punya aksi sendiri; jangan ikut membuka node.
      if (event.target !== event.currentTarget) return;
      // Fungu: Enter/F2 pada catatan membuka edit inline; Spasi tetap hanya memilih.
      if (node.kind === "note" && (event.key === "Enter" || event.key === "F2")) {
        event.preventDefault();
        startNoteEdit(node.note);
        return;
      }
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activateNode(node);
    },
    [activateNode, startNoteEdit],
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

  // Klik kanan hanya meminjamkan gaya terpilih selama menu terbuka. selectedKey tidak
  // disentuh: terpilih = sesi aktif di panel kanan, jadi node kembali semula saat menu
  // dipilih atau ditutup (docs/fungu/kanvas.md).
  const menuTaskKey = menu?.kind === "task" ? menu.key : null;
  const menuDraftKey = menu?.kind === "draft" ? menu.key : null;
  const menuNoteKey = menu?.kind === "note" ? menu.key : null;

  // Kartu baca menempel di kanan node (koordinat viewport, bukan scene) dan mengikuti pan/zoom.
  const readCardProjectName = useMemo(() => {
    if (!readingDraftNode) return "";
    const groupKey = canvasDraftGroupKey(readingDraftNode.draft);
    const group = model.projects.find((project) => project.key === groupKey);
    return group && group.kind !== "unassigned"
      ? group.name
      : intl.formatMessage({ id: "project.canvasNoProject" });
  }, [intl, model.projects, readingDraftNode]);
  const readCardPosition = readingDraftNode
    ? placeDraftCard(readingDraftNode, camera, viewportSize)
    : null;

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
        hidden={hudHidden}
        trailing={
          <CanvasToolbar
            zoomPercent={Math.round(camera.k * 100)}
            onZoomOut={() => zoomFromCenter(1 / 1.2)}
            onZoomIn={() => zoomFromCenter(1.2)}
            onFit={fitView}
            onTidy={tidyLayout}
          />
        }
        onCreateTask={onCreateTask}
        onCreateProject={onCreateProject}
        onOpenCommandCenter={onOpenCommandCenter}
        onOpenFocus={onOpenFocus}
        onOpenSettings={onOpenSettings}
        onOpenAutomations={onOpenAutomations}
        onOpenPluginStore={onOpenPluginStore}
      />

      <CanvasScene
        model={model}
        camera={camera}
        panning={panning}
        sceneMoving={sceneMoving}
        rasterTick={rasterTick}
        markerId={markerId}
        laterTaskKeys={laterTaskKeys}
        laterProjectKeys={laterProjectKeys}
        collapsed={collapsed}
        selectedKey={selectedKey}
        selectedProjectKey={selectedProjectKey}
        draggingKey={draggingKey}
        resizingKey={resizingKey}
        menuTaskKey={menuTaskKey}
        menuDraftKey={menuDraftKey}
        readingDraftKey={readDraftKey}
        editingNoteId={editingNoteId}
        menuNoteKey={menuNoteKey}

        isTaskActive={isTaskActive}
        onNodeKeyDown={handleNodeKeyDown}
        onOpenTaskMenu={openMenu}
        onOpenDraftMenu={openDraftMenu}
        onOpenNoteMenu={openNoteMenu}
        onNoteCommit={commitNoteEdit}
        {...(onCreateTaskInProject
          ? {
              onCreateChat: (node: CanvasProjectNode) => onCreateTaskInProject(node.project),
            }
          : {})}
        onToggleCollapse={(node) => toggleCollapsed(node.key)}
      />

      {readingDraftNode && readCardPosition ? (
        <CanvasDraftReadCard
          draft={readingDraftNode.draft}
          projectName={readCardProjectName}
          left={readCardPosition.left}
          top={readCardPosition.top}
          maxHeight={readCardPosition.maxHeight}
          onClose={() => closeReadCard()}
          // Jalankan menutup kartu tanpa mengembalikan fokus ke node: fokus pindah ke composer
          // chat baru yang baru diisi (docs/fungu/draft-prompt.md §3).
          onRun={() => {
            if (!readingDraftNode) return;
            closeReadCard(false);
            runDraft?.(readingDraftNode.draft);
          }}
          onDelete={() => {
            if (!readingDraftNode) return;
            closeReadCard(false);
            deleteDraft?.(readingDraftNode.draft);
          }}
        />
      ) : null}

      {menuElement}
      {renameElement}

      {model.projects.length === 0 && model.notes.length === 0 ? (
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
    </div>
  );
});
