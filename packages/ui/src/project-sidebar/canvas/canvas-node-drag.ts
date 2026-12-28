/**
 * Fungu: sesi pointer kanvas (pan, geser node, resize, pindah induk).
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file. Menyeret kelompok/project membawa
 * turunannya; tempat melepas menentukan kelompoknya (docs/fungu/pohon-kanvas.md §Mengelompokkan
 * tanpa hafalan).
 */
import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import type { RecordCanvasUndo } from "@/project-sidebar/canvas/canvas-history.js";
import type {
  CanvasModel,
  CanvasNode,
  CanvasNodeSize,
  CanvasPoint,
  CanvasPositions,
  CanvasSizes,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  canvasNodesInBox,
  planCanvasDrop,
  topCanvasKeys,
  type CanvasDropPlan,
} from "@/project-sidebar/canvas/canvas-grouping.js";
import { storedCanvasPoint } from "@/project-sidebar/canvas/canvas-combined.js";
import type { CanvasPicks } from "@/project-sidebar/canvas/canvas-picks.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import {
  startCanvasPointerDrag,
  type CanvasResizeEdge,
} from "@/project-sidebar/canvas/canvas-pointer-drag.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import { canvasDescendants } from "@/project-sidebar/canvas/canvas-tree.js";
import type {
  CanvasPlacement,
  CanvasTreeActions,
} from "@/project-sidebar/canvas/canvas-tree-actions.js";
import { snapToCanvasGrid } from "@/project-sidebar/canvas/canvas-view-config.js";
import type { CanvasSpacePanState } from "@/project-sidebar/canvas/canvas-window-keys.js";

/** Kotak lebih kecil dari ini dianggap geseran tidak sengaja, bukan kelompok kosong. */
const CANVAS_EMPTY_BOX_MIN_PX = 24;

/** Kotak teks yang sedang diedit tetap menerima pointer apa adanya. */
const CANVAS_TEXT_EDIT_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * Permukaan geser = latar dan isi scene (node, tombol node, centang). Kartu baca draf, menu, HUD,
 * dan bar mengambang berada di luar scene, jadi tidak ikut.
 */
function isCanvasPanSurface(event: ReactMouseEvent<HTMLDivElement>): boolean {
  const { target, currentTarget } = event;
  // contains: peristiwa dari portal (dialog) juga merambat lewat React ke kanvas.
  if (!(target instanceof Element) || !currentTarget.contains(target)) return false;
  if (target.closest(CANVAS_TEXT_EDIT_SELECTOR)) return false;
  return target === currentTarget || target.closest(".fungu-canvas-scene") !== null;
}

/** Yang sedang terjadi pada seretan; titik relatif terhadap kanvas. */
export type CanvasDragFeedback =
  | {
      kind: "node";
      keys: readonly string[];
      plan: CanvasDropPlan | null;
      point: CanvasPoint;
    }
  | {
      kind: "box";
      purpose: "pick" | "group";
      from: CanvasPoint;
      to: CanvasPoint;
      caught: readonly string[];
    };

export interface CanvasNodeDragOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  picks: CanvasPicks;
  treeActions: Pick<
    CanvasTreeActions,
    | "createGroup"
    | "groupNodes"
    | "moveNodes"
    | "placementOf"
    | "recordPlacements"
    | "restorePlacements"
    | "takeOutNodes"
  >;
  modelRef: RefObject<CanvasModel | null>;
  cameraRef: RefObject<CanvasCamera>;
  positionsRef: RefObject<CanvasPositions>;
  sizesRef: RefObject<CanvasSizes>;
  dragCleanupRef: RefObject<(() => void) | null>;
  spacePanRef: RefObject<CanvasSpacePanState>;
  userAdjustedRef: RefObject<boolean>;
  setPositions: Dispatch<SetStateAction<CanvasPositions>>;
  setSizes: Dispatch<SetStateAction<CanvasSizes>>;
  commitCamera(next: CanvasCamera): void;
  record: RecordCanvasUndo;
  /** Dipanggil di awal setiap penekanan pointer (tutup menu, sembunyikan petunjuk). */
  onPress(node: CanvasNode | null): void;
  onBackgroundClick(): void;
  onNodeClick(node: CanvasNode): void;
}

interface DragSession {
  /** Node yang dipindah; lebih dari satu bila yang diseret termasuk pilihan. */
  keys: string[];
  origin: CanvasPoint;
  /** `keys` beserta turunan yang punya posisi sendiri, dengan titik awalnya. */
  starts: Array<[key: string, point: CanvasPoint]>;
  before: Map<string, CanvasPlacement>;
}

function noteIdOf(key: string): string | null {
  return key.startsWith("note:") ? key.slice("note:".length) : null;
}

export function useCanvasNodeDrag(options: CanvasNodeDragOptions) {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [resizingKey, setResizingKey] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [feedback, setFeedback] = useState<CanvasDragFeedback | null>(null);
  const planRef = useRef<CanvasDropPlan | null>(null);
  /** Penekanan terakhir adalah geser paksa: `click` bawaan sesudahnya dibuang. */
  const suppressClickRef = useRef(false);
  const {
    containerRef,
    picks,
    treeActions,
    modelRef,
    cameraRef,
    positionsRef,
    sizesRef,
    dragCleanupRef,
    spacePanRef,
    userAdjustedRef,
    setPositions,
    setSizes,
    commitCamera,
    record,
    onPress,
    onBackgroundClick,
    onNodeClick,
  } = options;

  const {
    createGroup,
    groupNodes,
    moveNodes,
    placementOf,
    recordPlacements,
    restorePlacements,
    takeOutNodes,
  } = treeActions;
  const { pickedRef, toolRef, add: addPicks, toggle: togglePick, clear, setToolActive } = picks;

  const movePoints = useCallback(
    (points: ReadonlyArray<[string, CanvasPoint]>) => {
      const updates: CanvasPositions = {};
      for (const [key, point] of points) {
        const noteId = noteIdOf(key);
        // Posisi catatan dimiliki store catatan, bukan peta tata letak kanvas.
        if (noteId === null) updates[key] = point;
        else useCanvasNoteStore.getState().updateGeometry(noteId, { ...point, auto: false });
      }
      if (Object.keys(updates).length === 0) return;
      // Ref diperbarui seketika: langkah Urungkan membacanya begitu pointer dilepas.
      positionsRef.current = { ...positionsRef.current, ...updates };
      setPositions(positionsRef.current);
    },
    [positionsRef, setPositions],
  );

  const startSession = useCallback(
    (node: CanvasNode): DragSession => {
      const model = modelRef.current;
      const keys =
        model && pickedRef.current.has(node.key)
          ? topCanvasKeys(model, pickedRef.current)
          : [node.key];
      const starts = new Map<string, CanvasPoint>();
      const before = new Map<string, CanvasPlacement>();
      for (const root of keys) {
        const item = model?.nodeByKey.get(root);
        if (!model || !item) continue;
        const [placeKey, start] = storedCanvasPoint(model, root, { x: item.x, y: item.y });
        starts.set(placeKey, start);
        before.set(placeKey, placementOf(placeKey));
        if (placeKey !== root) {
          // Menggeser blok tampilan gabungan: isinya ikut tanpa mengubah posisi tersimpannya.
          before.set(root, placementOf(root));
          continue;
        }
        // Turunan tanpa posisi sendiri sudah mengikuti induknya lewat tata letak pohon.
        for (const key of canvasDescendants(model.tree, root)) {
          const placement = placementOf(key);
          if (!placement.point) continue;
          starts.set(key, placement.point);
          before.set(key, placement);
        }
      }
      return { keys, origin: { x: node.x, y: node.y }, starts: [...starts], before };
    },
    [modelRef, pickedRef, placementOf],
  );

  /** Menulis satu ukuran tersimpan; undefined menghapusnya. */
  const setSize = useCallback(
    (key: string, size: CanvasNodeSize | undefined) => {
      const { [key]: _removed, ...rest } = sizesRef.current;
      sizesRef.current = size ? { ...rest, [key]: size } : rest;
      setSizes(sizesRef.current);
    },
    [setSizes, sizesRef],
  );

  /** Mencatat geometri sebelum resize; hasilnya mendaftarkan satu langkah bila ada yang berubah. */
  const startResize = useCallback(
    (key: string): (() => void) | null => {
      const noteId = noteIdOf(key);
      if (noteId !== null) {
        const read = () => useCanvasNoteStore.getState().notes.find((item) => item.id === noteId);
        const note = read();
        if (!note) return null;
        const { x, y, width, height, auto = false } = note;
        return () => {
          const now = read();
          if (!now) return;
          if (now.x === x && now.y === y && now.width === width && now.height === height) return;
          record(() =>
            useCanvasNoteStore.getState().updateGeometry(noteId, { x, y, width, height, auto }),
          );
        };
      }
      const size = sizesRef.current[key];
      const model = modelRef.current;
      const [placeKey] = model ? storedCanvasPoint(model, key, { x: 0, y: 0 }) : [key];
      const placement = placementOf(placeKey);
      return () => {
        const nowSize = sizesRef.current[key];
        const point = placementOf(placeKey).point;
        if (
          nowSize?.width === size?.width &&
          nowSize?.height === size?.height &&
          point?.x === placement.point?.x &&
          point?.y === placement.point?.y
        )
          return;
        record(() => {
          setSize(key, size);
          restorePlacements(new Map([[placeKey, placement]]));
        });
      };
    },
    [modelRef, placementOf, record, restorePlacements, setSize, sizesRef],
  );

  /** Titik layar → relatif kanvas. */
  const toLocal = useCallback(
    (client: CanvasPoint): CanvasPoint => {
      const rect = containerRef.current?.getBoundingClientRect();
      return { x: client.x - (rect?.left ?? 0), y: client.y - (rect?.top ?? 0) };
    },
    [containerRef],
  );
  /** Titik layar → koordinat node. */
  const toWorld = useCallback(
    (client: CanvasPoint): CanvasPoint => {
      const local = toLocal(client);
      const { x, y, k } = cameraRef.current;
      return { x: (local.x - x) / k, y: (local.y - y) / k };
    },
    [cameraRef, toLocal],
  );

  const planAt = useCallback(
    (keys: readonly string[], client: CanvasPoint, ctrl: boolean): CanvasDropPlan | null => {
      const model = modelRef.current;
      if (!model) return null;
      const under: string[] = [];
      for (const element of document.elementsFromPoint(client.x, client.y)) {
        const zone = element.closest<HTMLElement>("[data-canvas-zone]")?.dataset.canvasZone;
        if (zone === "group" || zone === "out") return { type: "zone", zone };
        const key = element.closest<HTMLElement>("[data-canvas-node-key]")?.dataset.canvasNodeKey;
        if (key && !under.includes(key)) under.push(key);
      }
      return planCanvasDrop(model, keys, under, ctrl);
    },
    [modelRef],
  );

  /** true = aksinya sendiri yang memegang langkah Urungkan. */
  const applyPlan = useCallback(
    (
      plan: CanvasDropPlan | null,
      { keys, before }: Pick<DragSession, "keys" | "before">,
    ): boolean => {
      if (!plan || plan.type === "top") return false;
      let recorded: boolean;
      if (plan.type === "join") recorded = groupNodes(keys, before, plan.target);
      else if (plan.type === "out") recorded = takeOutNodes(plan.keys, before, false);
      else if (plan.type !== "zone") recorded = moveNodes(keys, plan.target, before);
      else {
        // Zona hanya tombol: titik lepasnya bukan tempat yang dipilih user untuk node.
        restorePlacements(before);
        recorded =
          plan.zone === "group" ? groupNodes(keys, before) : takeOutNodes(keys, before, true);
      }
      clear();
      return recorded;
    },
    [clear, groupNodes, moveNodes, restorePlacements, takeOutNodes],
  );

  const startPress = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>, forced: boolean) => {
      if (dragCleanupRef.current) return;
      const target = event.target as HTMLElement;
      // Tombol node punya aksi sendiri; editor nama/catatan harus menerima klik dan seleksi teks.
      // Geser paksa melewati keduanya (permukaannya sudah disaring isCanvasPanSurface).
      if (!forced && (event.button !== 0 || target.closest("button, input, textarea"))) return;
      // Geser paksa diperlakukan seperti menekan latar: tanpa node, alat, atau kotak.
      const nodeElement = forced ? null : target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      const tool = !forced && toolRef.current;
      const ctrlKey = event.ctrlKey || event.metaKey;
      // Alat Buat kelompok: menekan di mana saja, termasuk di atas node, memulai kotak.
      const node = key && !tool ? (modelRef.current?.nodeByKey.get(key) ?? null) : null;
      const box = !forced && !node && (tool || event.shiftKey || ctrlKey);
      const purpose = !tool && event.shiftKey ? "pick" : "group";
      onPress(node);
      // Handel tepi node memulai resize, bukan geser node (docs/fungu/kanvas.md).
      const resizeHandle = node ? target.closest<HTMLElement>("[data-canvas-resize]") : null;
      const resizeEdge =
        (resizeHandle?.dataset.canvasResize as CanvasResizeEdge | undefined) ?? null;
      planRef.current = null;
      const session = node && !resizeEdge ? startSession(node) : null;
      // Satu langkah per seretan, didaftarkan saat berakhir (dilepas, blur, atau pointercancel).
      let commitStep = session
        ? () => void recordPlacements(session.before)
        : node
          ? startResize(node.key)
          : null;
      dragCleanupRef.current = startCanvasPointerDrag(
        { event, node, resizeEdge, box, forced },
        {
          getCamera: () => cameraRef.current,
          onStart: (mode, startKey) => {
            if (mode === "resize" && startKey) setResizingKey(startKey);
            else if (mode === "node" && startKey) setDraggingKey(startKey);
            else if (mode === "pan") setPanning(true);
          },
          onThresholdCrossed: () => {
            // Menyeret node di luar pilihan berarti user sudah beralih; pilihan lama dilepas.
            if (node && !resizeEdge && !pickedRef.current.has(node.key)) clear();
          },
          onPanTo: (point) => {
            userAdjustedRef.current = true;
            commitCamera({ ...cameraRef.current, x: point.x, y: point.y });
          },
          onNodeMove: (_moveKey, point, client, ctrl) => {
            if (!session) return;
            // Node yang dipegang menempel ke grid; yang ikut terseret bergeser sejauh yang sama.
            const snapped = snapToCanvasGrid(point);
            const dx = snapped.x - session.origin.x;
            const dy = snapped.y - session.origin.y;
            movePoints(
              session.starts.map(([item, start]) => [item, { x: start.x + dx, y: start.y + dy }]),
            );
            const plan = planAt(session.keys, client, ctrl);
            planRef.current = plan;
            setFeedback({ kind: "node", keys: session.keys, plan, point: toLocal(client) });
          },
          onNodeDrop: () => {
            if (session && applyPlan(planRef.current, session)) commitStep = null;
          },
          onBoxMove: (from, to) => {
            const model = modelRef.current;
            if (!model) return;
            setFeedback({
              kind: "box",
              purpose,
              from: toLocal(from),
              to: toLocal(to),
              caught: canvasNodesInBox(model, toWorld(from), toWorld(to)),
            });
          },
          onBoxDrop: (from, to) => {
            const model = modelRef.current;
            if (!model) return;
            setToolActive(false);
            const caught = canvasNodesInBox(model, toWorld(from), toWorld(to));
            if (purpose === "pick") addPicks(caught);
            else if (caught.length > 0) {
              clear();
              groupNodes(caught);
            } else if (
              Math.min(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) >= CANVAS_EMPTY_BOX_MIN_PX
            ) {
              createGroup(
                model.branch,
                toWorld({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) }),
              );
            }
          },
          onNodeResize: (resizeKey, size, position) => {
            const model = modelRef.current;
            const [placeKey, place] =
              position && model
                ? storedCanvasPoint(model, resizeKey, position)
                : [resizeKey, position];
            const noteId = noteIdOf(resizeKey);
            if (noteId !== null) {
              const moved = placeKey === resizeKey ? place : undefined;
              useCanvasNoteStore.getState().updateGeometry(noteId, {
                width: size.width,
                height: size.height,
                ...(moved ? { ...moved, auto: false } : {}),
              });
              if (place && !moved) movePoints([[placeKey, place]]);
              return;
            }
            setSize(resizeKey, size);
            if (place) movePoints([[placeKey, place]]);
          },
          onEnd: () => {
            dragCleanupRef.current?.();
            dragCleanupRef.current = null;
            commitStep?.();
            setDraggingKey(null);
            setResizingKey(null);
            setPanning(false);
            setFeedback(null);
          },
          onClick: (mode, clickKey, { shift, ctrl }) => {
            const model = modelRef.current;
            if (mode === "box") {
              if (!tool) return;
              setToolActive(false);
              createGroup(model?.branch ?? null, toWorld({ x: event.clientX, y: event.clientY }));
              return;
            }
            if (mode === "pan") {
              clear();
              onBackgroundClick();
              return;
            }
            const clicked = clickKey ? model?.nodeByKey.get(clickKey) : undefined;
            if (!model || !clicked) return;
            const hasPicks = pickedRef.current.size > 0;
            if (ctrl && hasPicks) {
              if (pickedRef.current.has(clicked.key)) return;
              const keys = topCanvasKeys(model, pickedRef.current);
              const before = new Map(keys.map((item) => [item, placementOf(item)]));
              applyPlan(planCanvasDrop(model, keys, [clicked.key], true), { keys, before });
              return;
            }
            // Selama ada yang dicentang, klik node menambah/mengurangi pilihan, seperti galeri foto.
            if (shift || hasPicks) {
              if (clicked.key !== model.branch) togglePick(clicked.key);
              return;
            }
            onNodeClick(clicked);
          },
        },
      );
    },
    [
      addPicks,
      applyPlan,
      cameraRef,
      clear,
      commitCamera,
      createGroup,
      dragCleanupRef,
      groupNodes,
      modelRef,
      movePoints,
      onBackgroundClick,
      onNodeClick,
      onPress,
      pickedRef,
      placementOf,
      planAt,
      recordPlacements,
      setSize,
      setToolActive,
      startResize,
      startSession,
      toLocal,
      toWorld,
      togglePick,
      toolRef,
      userAdjustedRef,
    ],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => startPress(event, false),
    [startPress],
  );

  const isForcedPress = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) =>
      (event.button === 1 || (event.button === 0 && spacePanRef.current.held)) &&
      isCanvasPanSurface(event),
    [spacePanRef],
  );

  // Fase capture: geser paksa harus menang sebelum node, tombol, atau bar menerima penekanan.
  const handlePointerDownCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragCleanupRef.current) suppressClickRef.current = false;
      if (!isForcedPress(event)) return;
      event.stopPropagation();
      suppressClickRef.current = event.button === 0;
      if (spacePanRef.current.held) spacePanRef.current.used = true;
      startPress(event, true);
    },
    [dragCleanupRef, isForcedPress, spacePanRef, startPress],
  );

  /*
   * preventDefault di pointerdown tidak cukup untuk mematikan autoscroll tombol tengah, jadi
   * dicegah di mousedown. Untuk Spasi + klik kiri ini juga menahan fokus agar tidak pindah.
   */
  const handleMouseDownCapture = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      // Tombol kiri yang ditekan saat menyeret dengan tombol tengah bukan klik.
      if (event.button === 0 && (event.buttons & 4) !== 0) suppressClickRef.current = true;
      if (isForcedPress(event)) event.preventDefault();
    },
    [isForcedPress],
  );

  const handleClickCapture = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    // detail 0 = klik dari keyboard, tidak berhubungan dengan geseran.
    if (!suppressClickRef.current || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const handleAuxClickCapture = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 1 || !isCanvasPanSurface(event)) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const forcedPanHandlers = {
    onPointerDownCapture: handlePointerDownCapture,
    onMouseDownCapture: handleMouseDownCapture,
    onClickCapture: handleClickCapture,
    onDoubleClickCapture: handleClickCapture,
    onAuxClickCapture: handleAuxClickCapture,
  };

  return { draggingKey, resizingKey, panning, feedback, handlePointerDown, forcedPanHandlers };
}
