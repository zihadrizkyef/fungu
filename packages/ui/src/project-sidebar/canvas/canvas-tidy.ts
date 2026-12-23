/** Fungu: tombol Rapikan kanvas; dipisah dari CanvasView supaya view tetap di bawah batas file. */
import { useCallback, type Dispatch, type RefObject, type SetStateAction } from "react";
import type {
  CanvasModel,
  CanvasPositions,
  CanvasSizes,
} from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import { canvasDescendants } from "@/project-sidebar/canvas/canvas-tree.js";

export function useCanvasTidy({
  modelRef,
  positionsRef,
  sizesRef,
  userAdjustedRef,
  fitViewRef,
  setPositions,
  setSizes,
}: {
  modelRef: RefObject<CanvasModel | null>;
  positionsRef: RefObject<CanvasPositions>;
  sizesRef: RefObject<CanvasSizes>;
  userAdjustedRef: RefObject<boolean>;
  fitViewRef: RefObject<() => void>;
  setPositions: Dispatch<SetStateAction<CanvasPositions>>;
  setSizes: Dispatch<SetStateAction<CanvasSizes>>;
}): () => void {
  return useCallback(() => {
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
    // Wait for the layout-only model to commit before fitting its bounds.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => fitViewRef.current());
    });
  }, [fitViewRef, modelRef, positionsRef, setPositions, setSizes, sizesRef, userAdjustedRef]);
}
