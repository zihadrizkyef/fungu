/**
 * Fungu: sesi pointer kanvas (pan, geser node, resize, pindah induk).
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file. Menyeret kelompok/project membawa
 * turunannya; melepas di atas kelompok/project memindahkan induk (docs/fungu/pohon-kanvas.md).
 */
import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import type {
  CanvasModel,
  CanvasNode,
  CanvasPoint,
  CanvasPositions,
  CanvasSizes,
} from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import {
  startCanvasPointerDrag,
  type CanvasResizeEdge,
} from "@/project-sidebar/canvas/canvas-pointer-drag.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import { canMoveCanvasNode, canvasDescendants } from "@/project-sidebar/canvas/canvas-tree.js";
import type { CanvasPlacement } from "@/project-sidebar/canvas/canvas-tree-actions.js";

export interface CanvasNodeDragOptions {
  modelRef: RefObject<CanvasModel | null>;
  cameraRef: RefObject<CanvasCamera>;
  positionsRef: RefObject<CanvasPositions>;
  sizesRef: RefObject<CanvasSizes>;
  dragCleanupRef: RefObject<(() => void) | null>;
  userAdjustedRef: RefObject<boolean>;
  setPositions: Dispatch<SetStateAction<CanvasPositions>>;
  setSizes: Dispatch<SetStateAction<CanvasSizes>>;
  commitCamera(next: CanvasCamera): void;
  placementOf(key: string): CanvasPlacement;
  moveNode(key: string, target: string | null, before: CanvasPlacement): void;
  holdHudAside(): void;
  releaseHud(delayMs: number): void;
  /** Dipanggil di awal setiap penekanan pointer (tutup menu, sembunyikan petunjuk). */
  onPress(node: CanvasNode | null): void;
  onBackgroundClick(): void;
  onNodeClick(node: CanvasNode): void;
}

interface DragSession {
  /** Node yang diseret beserta turunan yang punya posisi sendiri, dengan titik awalnya. */
  starts: Array<[key: string, point: CanvasPoint]>;
  before: CanvasPlacement;
}

function noteIdOf(key: string): string | null {
  return key.startsWith("note:") ? key.slice("note:".length) : null;
}

export function useCanvasNodeDrag(options: CanvasNodeDragOptions) {
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [resizingKey, setResizingKey] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const dropTargetRef = useRef<string | null>(null);
  const {
    modelRef,
    cameraRef,
    positionsRef,
    sizesRef,
    dragCleanupRef,
    userAdjustedRef,
    setPositions,
    setSizes,
    commitCamera,
    placementOf,
    moveNode,
    holdHudAside,
    releaseHud,
    onPress,
    onBackgroundClick,
    onNodeClick,
  } = options;

  const updateDropTarget = useCallback((key: string | null) => {
    if (dropTargetRef.current === key) return;
    dropTargetRef.current = key;
    setDropTargetKey(key);
  }, []);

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
      setPositions((previous) => {
        const next = { ...previous, ...updates };
        positionsRef.current = next;
        return next;
      });
    },
    [positionsRef, setPositions],
  );

  const startSession = useCallback(
    (node: CanvasNode): DragSession => {
      const model = modelRef.current;
      const starts: DragSession["starts"] = [[node.key, { x: node.x, y: node.y }]];
      // Turunan tanpa posisi sendiri sudah mengikuti induknya lewat tata letak pohon.
      for (const key of model ? canvasDescendants(model.tree, node.key) : []) {
        const { point } = placementOf(key);
        if (point) starts.push([key, point]);
      }
      return { starts, before: placementOf(node.key) };
    },
    [modelRef, placementOf],
  );

  const findDropTarget = useCallback(
    (key: string, client: CanvasPoint): string | null => {
      const model = modelRef.current;
      if (!model) return null;
      for (const element of document.elementsFromPoint(client.x, client.y)) {
        const target =
          element.closest<HTMLElement>("[data-canvas-node-key]")?.dataset.canvasNodeKey;
        if (!target || target === key) continue;
        const kind = model.nodeByKey.get(target)?.kind;
        if (kind !== "group" && kind !== "project") continue;
        if (canMoveCanvasNode(model.tree, key, target)) return target;
      }
      return null;
    },
    [modelRef],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || dragCleanupRef.current) return;
      const target = event.target as HTMLElement;
      // Tombol node punya aksi sendiri; editor nama/catatan harus menerima klik dan seleksi teks.
      if (target.closest("button, input, textarea")) return;
      const nodeElement = target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      const node = key ? (modelRef.current?.nodeByKey.get(key) ?? null) : null;
      onPress(node);
      // Handel tepi node memulai resize, bukan geser node (docs/fungu/kanvas.md).
      const resizeHandle = target.closest<HTMLElement>("[data-canvas-resize]");
      const resizeEdge =
        (resizeHandle?.dataset.canvasResize as CanvasResizeEdge | undefined) ?? null;
      const session = node && !resizeEdge ? startSession(node) : null;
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
          onNodeMove: (moveKey, point, client) => {
            const origin = session?.starts[0]?.[1];
            if (!session || !origin) return;
            const dx = point.x - origin.x;
            const dy = point.y - origin.y;
            movePoints(
              session.starts.map(([item, start]) => [item, { x: start.x + dx, y: start.y + dy }]),
            );
            updateDropTarget(findDropTarget(moveKey, client));
          },
          onNodeDrop: (dropKey) => {
            const dropTarget = dropTargetRef.current;
            if (dropTarget && session) moveNode(dropKey, dropTarget, session.before);
          },
          onNodeResize: (resizeKey, size, position) => {
            const noteId = noteIdOf(resizeKey);
            if (noteId !== null) {
              useCanvasNoteStore.getState().updateGeometry(noteId, {
                width: size.width,
                height: size.height,
                ...(position ? { ...position, auto: false } : {}),
              });
              return;
            }
            setSizes((previous) => {
              const next = { ...previous, [resizeKey]: size };
              sizesRef.current = next;
              return next;
            });
            if (position) movePoints([[resizeKey, position]]);
          },
          onEnd: () => {
            dragCleanupRef.current?.();
            dragCleanupRef.current = null;
            setDraggingKey(null);
            setResizingKey(null);
            setPanning(false);
            updateDropTarget(null);
            releaseHud(450);
          },
          onClick: (mode, clickKey) => {
            if (mode === "pan") {
              onBackgroundClick();
              return;
            }
            const clicked = clickKey ? modelRef.current?.nodeByKey.get(clickKey) : undefined;
            if (clicked) onNodeClick(clicked);
          },
        },
      );
    },
    [
      cameraRef,
      commitCamera,
      dragCleanupRef,
      findDropTarget,
      holdHudAside,
      modelRef,
      moveNode,
      movePoints,
      onBackgroundClick,
      onNodeClick,
      onPress,
      releaseHud,
      setSizes,
      sizesRef,
      startSession,
      updateDropTarget,
      userAdjustedRef,
    ],
  );

  return { draggingKey, resizingKey, panning, dropTargetKey, handlePointerDown };
}
