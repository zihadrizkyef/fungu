import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import { CanvasBranchBar } from "@/project-sidebar/canvas/canvas-branch-bar.js";
import { buildCanvasModel } from "@/project-sidebar/canvas/canvas-build.js";
import { useCanvasNodeDrag } from "@/project-sidebar/canvas/canvas-node-drag.js";
import { useCanvasWindowKeys } from "@/project-sidebar/canvas/canvas-window-keys.js";
import { useCanvasReveal } from "@/project-sidebar/canvas/canvas-reveal.js";
import { canvasDescendants } from "@/project-sidebar/canvas/canvas-tree.js";
import { useCanvasTreeActions } from "@/project-sidebar/canvas/canvas-tree-actions.js";
import { useCanvasNoteActions } from "@/project-sidebar/canvas/canvas-note-actions.js";
import {
  canvasBounds,
  type CanvasModel,
  type CanvasPoint,
  type CanvasPositions,
  type CanvasSizes,
  type CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasNodeInteractions } from "@/project-sidebar/canvas/canvas-node-interactions.js";
import { useCanvasNotePaletteSync } from "@/project-sidebar/canvas/canvas-note-palette.js";
import { CanvasScene, CanvasToolbar } from "@/project-sidebar/canvas/canvas-scene.js";
import { useCanvasTaskMenu } from "@/project-sidebar/canvas/canvas-node-menu.js";
import { cameraForBounds, readCanvasReservedRightPx } from "@/project-sidebar/canvas/canvas-fit.js";
import {
  CanvasDraftReadCardLayer,
  useDraftReadCard,
} from "@/project-sidebar/canvas/canvas-draft-read.js";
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
  onDeleteProject,
  laterProjectKeys,
  onSetProjectLater,
  chatPanelHidden = false,
  onRequestChatPanelHidden,
  promptDrafts = NO_PROMPT_DRAFTS,
  runDraft,
  deleteDraft,
  knownProjectIds,
}: CanvasViewProps) {
  const { intl } = useZCodeIntl();
  const [initialState] = useState(() => readCanvasState(storageScope, legacyStorageKeys));
  const [positions, setPositions] = useState<CanvasPositions>(initialState.positions);
  const [sizes, setSizes] = useState<CanvasSizes>(initialState.sizes);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(initialState.collapsed));
  const [camera, setCamera] = useState<CanvasCamera>(initialState.camera ?? { x: 0, y: 0, k: 1 });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedProjectKey, setSelectedProjectKey] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  // Scene memakai will-change hanya selama pan/zoom; lihat catatan di canvas.css.
  const [sceneMoving, setSceneMoving] = useState(false);
  const [rasterTick, setRasterTick] = useState(0);
  const [hintHidden, setHintHidden] = useState(false);
  const [revealKey, setRevealKey] = useState<string | null>(null);
  // HUD menyingkir saat kanvas digeser/di-zoom (bukan saat klik biasa) lalu kembali.
  const { hidden: hudHidden, hold: holdHudAside, release: releaseHud } = useCanvasHudAutoHide();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef(camera);
  const userAdjustedRef = useRef(Boolean(initialState.camera));
  const didInitialFitRef = useRef(false);
  const fitViewRef = useRef<() => void>(() => {});
  const modelRef = useRef<CanvasModel | null>(null);
  const positionsRef = useRef(positions);
  const sizesRef = useRef(sizes);
  const collapsedRef = useRef(collapsed);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  // Fungu: kamera per cabang ("" = Semua); cameraRef selalu milik cabang yang sedang tampil.
  const branchCamerasRef = useRef(new Map(Object.entries(initialState.branchCameras)));
  const shownBranchRef = useRef<string | null>(null);
  const markerId = `fungu-canvas-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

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

  const select = useCallback((key: string | null) => {
    setSelectedProjectKey(null);
    setSelectedKey(key);
  }, []);
  const setPosition = useCallback((key: string, point: CanvasPoint | undefined) => {
    const { [key]: _removed, ...rest } = positionsRef.current;
    const next = point ? { ...rest, [key]: point } : rest;
    positionsRef.current = next;
    setPositions(next);
  }, []);
  const expand = useCallback((keys: readonly string[]) => {
    if (!keys.some((key) => collapsedRef.current.has(key))) return;
    const next = new Set(collapsedRef.current);
    for (const key of keys) next.delete(key);
    collapsedRef.current = next;
    setCollapsed(next);
  }, []);
  const clearReveal = useCallback(() => setRevealKey(null), []);
  const focusNode = useCallback((key: string) => {
    // Klik di luar editor memindahkan fokus dengan sengaja; hanya pulihkan bila fokus benar-benar hilang.
    window.requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      containerRef.current
        ?.querySelector<HTMLElement>(`[data-canvas-node-key="${CSS.escape(key)}"]`)
        ?.focus({ preventScroll: true });
    });
  }, []);
  // Fungu: kelompok, pindah induk, dan cabang (docs/fungu/pohon-kanvas.md).
  const treeActions = useCanvasTreeActions({
    storageScope,
    modelRef,
    positionsRef,
    setPosition,
    expand,
    select,
    reveal: setRevealKey,
    focusNode,
    onCreateTaskInProject,
  });
  const {
    groups,
    parents,
    branch,
    editingGroupId,
    enterBranch,
    leaveBranch,
    showNode,
    createChatIn,
  } = treeActions;

  // Fungu: catatan kanvas (docs/fungu/catatan-kanvas.md). Scope kanvas = Host, nilai yang sama
  // dengan kunci tata letak; kanvas hanya menampilkan catatan milik scope ini.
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
    expand,
    reveal: setRevealKey,
    setSelectedKey,
    setSelectedProjectKey,
  });

  const model = useMemo(
    () =>
      buildCanvasModel({
        tree,
        projects,
        collapsed,
        positions,
        sizes,
        drafts: promptDrafts,
        notes,
        groups,
        parents,
        branch,
        knownProjectIds,
      }),
    [
      tree,
      projects,
      collapsed,
      positions,
      sizes,
      promptDrafts,
      notes,
      groups,
      parents,
      branch,
      knownProjectIds,
    ],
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
    // Di cabang, breadcrumb menutup sebagian atas dan panel chat biasanya terbuka di kanan.
    const next =
      currentModel.branch === null
        ? cameraForBounds(element, canvasBounds(currentModel))
        : cameraForBounds(
            element,
            canvasBounds(currentModel),
            readCanvasReservedRightPx(element),
            undefined,
            34,
          );
    if (!next) return;
    userAdjustedRef.current = false;
    commitCamera(next);
    markSceneMoving();
  }, [commitCamera, markSceneMoving]);
  fitViewRef.current = fitView;

  // Flow A: seluruh status kartu baca (node yang dibaca, tutup, fokus kembali) ada di hook.
  const { readDraftKey, readingDraftNode, closeReadCard, showDraftCard, toggleDraftCard } =
    useDraftReadCard({
      model,
      modelRef,
      containerRef,
      commitCamera,
      markSceneMoving,
      userAdjustedRef,
    });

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
    if (model.nodes.length === 0) return;
    didInitialFitRef.current = true;
    fitView();
  }, [fitView, initialState.camera, model.nodes.length]);

  useLayoutEffect(() => {
    // Fungu: berpindah cabang menyimpan kamera cabang lama dan memulihkan milik cabang baru; kunjungan
    // pertama memuat seluruh cabang (docs/fungu/pohon-kanvas.md §Aturan cabang).
    const previous = shownBranchRef.current;
    if (previous === model.branch) return;
    branchCamerasRef.current.set(previous ?? "", cameraRef.current);
    shownBranchRef.current = model.branch;
    const saved = branchCamerasRef.current.get(model.branch ?? "");
    if (!saved) {
      fitView();
      return;
    }
    userAdjustedRef.current = true;
    commitCamera(saved);
    markSceneMoving();
  }, [commitCamera, fitView, markSceneMoving, model.branch]);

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

  const saveLayout = useCallback(() => {
    const cameras = new Map(branchCamerasRef.current);
    cameras.set(shownBranchRef.current ?? "", cameraRef.current);
    const rootCamera = cameras.get("") ?? null;
    cameras.delete("");
    writeCanvasState(storageScope, {
      positions: positionsRef.current,
      sizes: sizesRef.current,
      collapsed: Array.from(collapsedRef.current),
      camera: rootCamera,
      branchCameras: Object.fromEntries(cameras),
    });
  }, [storageScope]);

  useEffect(() => {
    const timer = window.setTimeout(saveLayout, CANVAS_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [camera, collapsed, positions, saveLayout, sizes]);

  useEffect(
    () => () => {
      dragCleanupRef.current?.();
      saveLayout();
    },
    [saveLayout],
  );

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
    // Catatan yang disembunyikan (project lepas fokus/dilipat) atau dihapus harus keluar dari mode edit.
    if (editingNoteId && !model.nodeByKey.has(`note:${editingNoteId}`)) {
      clearEditingNote();
    }
  }, [clearEditingNote, editingNoteId, model.nodeByKey, selectedKey, selectedProjectKey]);

  // Fungu: palet Ctrl+K (fokus catatan + daftar catatan yang tampil) dikelola hook sendiri.
  useCanvasNotePaletteSync({ model, showNode });
  useCanvasReveal({
    model,
    revealKey,
    clearReveal,
    showNode,
    containerRef,
    cameraRef,
    userAdjustedRef,
    commitCamera,
    markSceneMoving,
  });

  const toggleCollapsed = useCallback((key: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      collapsedRef.current = next;
      return next;
    });
  }, []);

  // Aksi node (klik, klik ganda, keyboard) dipisah ke hook; aturannya sama untuk semua jenis node.
  const { activateNode, openDraftCard, handleDoubleClick, handleNodeKeyDown } =
    useCanvasNodeInteractions({
      modelRef,
      closeReadCard,
      showDraftCard,
      toggleDraftCard,
      startNoteEdit,
      toggleCollapsed,
      selectedKey,
      treeActions,
      onSelectTask,
      setSelectedKey,
      setSelectedProjectKey,
    });

  const branchNode = model.branch === null ? null : (model.allNodes.get(model.branch) ?? null);

  const {
    menu,
    openMenu,
    openDraftMenu,
    openNoteMenu,
    openGroupMenu,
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
    onDeleteProject,
    laterProjectKeys,
    onSetProjectLater,
    onOpenFocus,
    onReadDraft: openDraftCard,
    onRunDraft: runDraft,
    onDeleteDraft: deleteDraft,
    onCreateNote: (world) => createNote(branchNode, world),
    onCreateNoteInProject: (node) => createNote(node),
    onStartNoteEdit: startNoteEdit,
    onDeleteNote: deleteNote,
    model,
    onMoveNode: treeActions.moveNode,
    onCreateGroup: (world) => treeActions.createGroup(model.branch, world),
    treeActions: {
      onEnterBranch: enterBranch,
      onCreateGroup: (parent) => treeActions.createGroup(parent),
      onCreateNote: (node) => createNote(node),
      onRenameGroup: treeActions.renameGroup,
      onDeleteGroup: treeActions.deleteGroup,
      ...(onCreateTaskInProject ? { onCreateChat: createChatIn } : {}),
    },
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

  useCanvasWindowKeys({ leaveBranch, onOpenCommandCenter });

  const { draggingKey, resizingKey, panning, dropTargetKey, handlePointerDown } = useCanvasNodeDrag(
    {
      modelRef,
      cameraRef,
      positionsRef,
      sizesRef,
      dragCleanupRef,
      userAdjustedRef,
      setPositions,
      setSizes,
      commitCamera,
      placementOf: treeActions.placementOf,
      moveNode: treeActions.moveNode,
      holdHudAside,
      releaseHud,
      onPress: (node) => {
        setHintHidden(true);
        closeMenu();
        // Fungu: klik latar (bukan node) menyembunyikan panel chat, sama seperti tombol X. Klik node
        // dilewati karena membuka chat akan menampilkan panel lagi (tidak berkedip).
        if (!node) onRequestChatPanelHidden?.();
      },
      onBackgroundClick: () => {
        // Klik latar kanvas menutup kartu baca (flow A) sekaligus melepas sorotan node.
        closeReadCard();
        select(null);
      },
      onNodeClick: activateNode,
    },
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
    const current = modelRef.current;
    if (!current) return;
    // Fungu: di dalam cabang hanya cabang itu yang dirapikan. Catatan yang punya induk ikut pohon;
    // catatan bebas tetap di tempat user (docs/fungu/pohon-kanvas.md §Tata letak).
    const nextPositions = { ...positionsRef.current };
    const nextSizes = { ...sizesRef.current };
    const inside = canvasDescendants(current.tree, current.branch);
    for (const key of current.branch === null ? inside : [current.branch, ...inside]) {
      delete nextPositions[key];
      delete nextSizes[key];
      const node = current.allNodes.get(key);
      if (node?.kind === "note" && current.tree.parentOf.get(key) !== null) {
        useCanvasNoteStore.getState().updateGeometry(node.note.id, { auto: true });
      }
    }
    positionsRef.current = nextPositions;
    sizesRef.current = nextSizes;
    setPositions(nextPositions);
    setSizes(nextSizes);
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
        onCreateTask={
          branchNode && onCreateTaskInProject ? () => createChatIn(branchNode) : onCreateTask
        }
        onOpenCommandCenter={onOpenCommandCenter}
        onOpenFocus={onOpenFocus}
        onOpenSettings={onOpenSettings}
        onOpenAutomations={onOpenAutomations}
        onOpenPluginStore={onOpenPluginStore}
      />

      <CanvasBranchBar model={model} onEnter={enterBranch} onOpenTask={activateNode} />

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
        editingGroupId={editingGroupId}
        dropTargetKey={dropTargetKey}
        isTaskActive={isTaskActive}
        onNodeKeyDown={handleNodeKeyDown}
        onOpenTaskMenu={openMenu}
        onOpenDraftMenu={openDraftMenu}
        onOpenNoteMenu={openNoteMenu}
        onNoteCommit={commitNoteEdit}
        {...(onCreateTaskInProject ? { onCreateChat: createChatIn } : {})}
        onToggleCollapse={toggleCollapsed}
        onEnterBranch={enterBranch}
        onOpenGroupMenu={openGroupMenu}
        onGroupNameCommit={treeActions.commitGroupName}
      />

      {readingDraftNode ? (
        <CanvasDraftReadCardLayer
          node={readingDraftNode}
          camera={camera}
          viewportSize={viewportSize}
          projects={model.projects}
          onClose={() => closeReadCard()}
          // Jalankan menutup kartu tanpa mengembalikan fokus ke node: fokus pindah ke composer
          // chat baru yang baru diisi (docs/fungu/draft-prompt.md §3).
          onRun={(draft) => {
            closeReadCard(false);
            runDraft?.(draft);
          }}
          onDelete={(draft) => {
            closeReadCard(false);
            deleteDraft?.(draft);
          }}
        />
      ) : null}

      {menuElement}
      {renameElement}

      {model.nodes.length === 0 ? (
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
