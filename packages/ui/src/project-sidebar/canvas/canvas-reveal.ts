/**
 * Fungu: menggeser kamera seperlunya sampai sebuah node terlihat (docs/fungu/pohon-kanvas.md).
 *
 * Node baru atau node di cabang lain belum ada di model saat diminta, jadi permintaan menunggu
 * sampai node itu digambar. Permintaan dari palet Ctrl+K datang lewat store pohon.
 */
import { useEffect, type RefObject } from "react";
import type { CanvasModel } from "@/project-sidebar/canvas/canvas-model.js";
import { readCanvasReservedRightPx } from "@/project-sidebar/canvas/canvas-fit.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import { useCanvasTreeStore } from "@/project-sidebar/canvas/canvas-tree-store.js";
import { CANVAS_VIEW_PADDING_PX } from "@/project-sidebar/canvas/canvas-view-config.js";

/** HUD dan breadcrumb mengambang di atas kanvas. */
const TOP_CHROME_PX = 84;
/** Bar bawah mengambang di bawah kanvas. */
const BOTTOM_CHROME_PX = 62;

export interface CanvasRevealOptions {
  model: CanvasModel;
  revealKey: string | null;
  clearReveal(): void;
  showNode(key: string): void;
  containerRef: RefObject<HTMLDivElement | null>;
  cameraRef: RefObject<CanvasCamera>;
  userAdjustedRef: RefObject<boolean>;
  commitCamera(next: CanvasCamera): void;
  markSceneMoving(): void;
}

export function useCanvasReveal({
  model,
  revealKey,
  clearReveal,
  showNode,
  containerRef,
  cameraRef,
  userAdjustedRef,
  commitCamera,
  markSceneMoving,
}: CanvasRevealOptions): void {
  const requestedKey = useCanvasTreeStore((state) => state.revealRequest);

  useEffect(() => {
    if (requestedKey === null || !model.tree.parentOf.has(requestedKey)) return;
    useCanvasTreeStore.getState().requestReveal(null);
    showNode(requestedKey);
  }, [model.tree, requestedKey, showNode]);

  useEffect(() => {
    const element = containerRef.current;
    const node = revealKey === null ? undefined : model.nodeByKey.get(revealKey);
    if (!element || !node) return;
    clearReveal();
    const camera = cameraRef.current;
    const margin = CANVAS_VIEW_PADDING_PX;
    const left = camera.x + node.x * camera.k;
    const top = camera.y + node.y * camera.k;
    const overRight =
      left +
      node.width * camera.k -
      (element.clientWidth - readCanvasReservedRightPx(element) - margin);
    const overBottom = top + node.height * camera.k - (element.clientHeight - BOTTOM_CHROME_PX);
    const dx = left < margin ? margin - left : overRight > 0 ? -overRight : 0;
    const dy = top < TOP_CHROME_PX ? TOP_CHROME_PX - top : overBottom > 0 ? -overBottom : 0;
    if (dx === 0 && dy === 0) return;
    userAdjustedRef.current = true;
    commitCamera({ ...camera, x: camera.x + dx, y: camera.y + dy });
    markSceneMoving();
  }, [
    cameraRef,
    clearReveal,
    commitCamera,
    containerRef,
    markSceneMoving,
    model.nodeByKey,
    revealKey,
    userAdjustedRef,
  ]);
}
