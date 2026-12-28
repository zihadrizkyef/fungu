/** Fungu: tombol Rapikan kanvas; dipisah dari CanvasView supaya view tetap di bawah batas file. */
import { useCallback, type Dispatch, type RefObject, type SetStateAction } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { RecordCanvasUndo } from "@/project-sidebar/canvas/canvas-history.js";
import type {
  CanvasModel,
  CanvasPositions,
  CanvasSizes,
} from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import { combinedPositionKey } from "@/project-sidebar/canvas/canvas-combined.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import { canvasDescendants } from "@/project-sidebar/canvas/canvas-tree.js";

/** Mengembalikan entri `keys` di `current` ke keadaan `before`, termasuk ketiadaannya. */
function restoreEntries<T>(
  current: Readonly<Record<string, T>>,
  before: Readonly<Record<string, T>>,
  keys: readonly string[],
): Record<string, T> {
  const next = { ...current };
  for (const key of keys) {
    const value = before[key];
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  return next;
}

export function useCanvasTidy({
  modelRef,
  positionsRef,
  sizesRef,
  cameraRef,
  userAdjustedRef,
  fitViewRef,
  setPositions,
  setSizes,
  commitCamera,
  record,
}: {
  modelRef: RefObject<CanvasModel | null>;
  positionsRef: RefObject<CanvasPositions>;
  sizesRef: RefObject<CanvasSizes>;
  cameraRef: RefObject<CanvasCamera>;
  userAdjustedRef: RefObject<boolean>;
  fitViewRef: RefObject<() => void>;
  setPositions: Dispatch<SetStateAction<CanvasPositions>>;
  setSizes: Dispatch<SetStateAction<CanvasSizes>>;
  commitCamera(next: CanvasCamera): void;
  record: RecordCanvasUndo;
}): () => void {
  const { intl } = useZCodeIntl();
  return useCallback(() => {
    const current = modelRef.current;
    if (!current) return;
    // Fungu: di dalam cabang hanya cabang itu yang dirapikan. Catatan yang punya induk ikut pohon;
    // catatan bebas tetap di tempat user (docs/fungu/pohon-kanvas.md §Tata letak).
    const positionsBefore = positionsRef.current;
    const sizesBefore = sizesRef.current;
    const cameraBefore = cameraRef.current;
    const adjustedBefore = userAdjustedRef.current;
    const nextPositions = { ...positionsBefore };
    const nextSizes = { ...sizesBefore };
    const keys =
      current.branch === null
        ? canvasDescendants(current.tree, null)
        : current.roots.flatMap((root) => [
            // Letak node pilihan di Semua bukan bagian tampilan gabungan; hanya bloknya yang dirapikan.
            root === current.branch ? root : combinedPositionKey(root),
            ...canvasDescendants(current.tree, root),
          ]);
    const notesBefore: Array<[id: string, geometry: { x: number; y: number; auto: boolean }]> = [];
    for (const key of keys) {
      delete nextPositions[key];
      delete nextSizes[key];
      const node = current.allNodes.get(key);
      if (node?.kind === "note" && current.tree.parentOf.get(key) !== null) {
        const { id, x, y, auto = false } = node.note;
        notesBefore.push([id, { x, y, auto }]);
        useCanvasNoteStore.getState().updateGeometry(id, { auto: true });
      }
    }
    positionsRef.current = nextPositions;
    sizesRef.current = nextSizes;
    setPositions(nextPositions);
    setSizes(nextSizes);
    userAdjustedRef.current = false;
    // Wait for the layout-only model to commit before fitting its bounds.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => fitViewRef.current());
    });

    const undo = record(() => {
      positionsRef.current = restoreEntries(positionsRef.current, positionsBefore, keys);
      sizesRef.current = restoreEntries(sizesRef.current, sizesBefore, keys);
      setPositions(positionsRef.current);
      setSizes(sizesRef.current);
      for (const [id, geometry] of notesBefore) {
        useCanvasNoteStore.getState().updateGeometry(id, geometry);
      }
      // Tiap cabang punya kamera sendiri; jangan timpa kamera cabang lain.
      if (modelRef.current?.branch !== current.branch) return;
      userAdjustedRef.current = adjustedBefore;
      commitCamera(cameraBefore);
    });
    toast(intl.formatMessage({ id: "project.canvasTidied" }), {
      variant: "success",
      actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
      onAction: undo,
      durationMs: 7000,
      dedupeKey: "fungu-canvas-tidy",
    });
  }, [
    cameraRef,
    commitCamera,
    fitViewRef,
    intl,
    modelRef,
    positionsRef,
    record,
    setPositions,
    setSizes,
    sizesRef,
    userAdjustedRef,
  ]);
}
