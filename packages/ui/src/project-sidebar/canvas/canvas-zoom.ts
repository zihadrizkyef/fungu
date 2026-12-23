/**
 * Fungu: zoom dan geser kanvas lewat roda/pinch serta tombol zoom (docs/fungu/kanvas.md).
 */
import { useCallback, useEffect, type RefObject } from "react";
import { readCanvasReservedRightPx } from "@/project-sidebar/canvas/canvas-fit.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import {
  CANVAS_ZOOM_MAX,
  CANVAS_ZOOM_MIN,
  CANVAS_ZOOM_RATE_PINCH,
  CANVAS_ZOOM_RATE_WHEEL,
  clamp,
  isMouseWheel,
} from "@/project-sidebar/canvas/canvas-view-config.js";

export interface CanvasZoomOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  cameraRef: RefObject<CanvasCamera>;
  userAdjustedRef: RefObject<boolean>;
  commitCamera(next: CanvasCamera): void;
  markSceneMoving(): void;
  closeMenu(): void;
  setHintHidden(hidden: boolean): void;
}

export function useCanvasZoom({
  containerRef,
  cameraRef,
  userAdjustedRef,
  commitCamera,
  markSceneMoving,
  closeMenu,
  setHintHidden,
}: CanvasZoomOptions) {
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
    [cameraRef, commitCamera, containerRef, markSceneMoving, userAdjustedRef],
  );

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      // Kartu baca draf dan daftar tujuan harus bisa digulir; roda di atasnya bukan zoom/pan.
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-canvas-readcard], .fungu-canvas-move-list")) return;
      event.preventDefault();
      // Roda di atas kontrol zoom bukan geser/zoom kanvas, tetapi Ctrl+roda tetap tidak boleh
      // diteruskan menjadi zoom halaman; karena itu keluar sesudah preventDefault.
      if (target?.closest(".fungu-canvas-toolbar, .fungu-canvas-dock")) return;
      setHintHidden(true);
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
  }, [
    cameraRef,
    closeMenu,
    commitCamera,
    containerRef,
    markSceneMoving,
    setHintHidden,
    userAdjustedRef,
    zoomAt,
  ]);

  // Tombol zoom berpusat di tengah area yang tidak tertutup panel chat.
  const zoomFromCenter = useCallback(
    (factor: number) => {
      const element = containerRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const visibleWidth = rect.width - readCanvasReservedRightPx(element);
      setHintHidden(true);
      zoomAt(rect.left + visibleWidth / 2, rect.top + rect.height / 2, factor);
    },
    [containerRef, setHintHidden, zoomAt],
  );

  return { zoomFromCenter };
}
