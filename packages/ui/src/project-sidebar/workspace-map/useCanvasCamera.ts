import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { cameraFor, readCamera, writeCamera } from "./camera.js";
import {
  ZOOM_MIN,
  adjustForResize,
  applyWheel,
  cameraFromFit,
  offsetToPoint,
  zoomAt,
  type Camera,
} from "./gesture.js";
import { easeInOut, mixCamera, prefersReducedMotion, progress, sameCamera } from "./animation.js";
import { fitTransform, type MapLayout } from "./model.js";

/**
 * Camera state of the project map (T-173): viewport measuring, the per-view restore,
 * the 0.4 s tween, wheel gestures and persistence.
 *
 * Kept out of `WorkspaceMap.tsx` so the component stays under the 800-line gate and so
 * the camera has one owner. Gestures and drags call `setDirect` (no tween, K-09);
 * layout changes, "Pas ke layar" and the double-click placement call `animate`.
 */

const CAMERA_SAVE_DELAY_MS = 300;
/** How long a pending "place under the pointer" waits for its card to be laid out. */
const PLACE_WAIT_MS = 2000;

export interface CanvasCamera {
  camera: Camera;
  viewport: { w: number; h: number };
  canvasRef: RefObject<HTMLDivElement | null>;
  /** Latest camera, for pointer handlers that must not wait for a render. */
  cameraRef: RefObject<Camera>;
  /** Move to `to` with the 0.4 s ease (respects `prefers-reduced-motion`). */
  animate(to: Camera): void;
  /** Move immediately, batched to one state update per frame. */
  setDirect(next: Camera): void;
  /** Fit the whole layout into the viewport with the tween. */
  fit(): void;
  /** Zoom around the viewport centre by `factor` (toolbar buttons). */
  zoomBy(factor: number): void;
  /** Skip the next automatic refit (after the user resized a card). */
  skipNextFit(): void;
  /**
   * When the card `key` appears in the layout, hand `pin` the drag offset that puts its
   * centre on the canvas point (px, py) and keep the camera still instead of refitting
   * (T-256, legacy T-073 `lewatiPas` + `offsetKeTitik`).
   */
  placeNode(
    key: string,
    px: number,
    py: number,
    pin: (key: string, offset: { x: number; y: number }) => void,
  ): void;
}

export function useCanvasCamera(layout: MapLayout, viewId: string | null): CanvasCamera {
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, k: 1 });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<Camera>(camera);
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const tweenRef = useRef(0);
  const frameRef = useRef(0);
  const firstCameraRef = useRef(false);
  const skipNextFitRef = useRef(false);
  const placeRef = useRef<{
    key: string;
    px: number;
    py: number;
    until: number;
    pin: (key: string, offset: { x: number; y: number }) => void;
  } | null>(null);
  const lastSignatureRef = useRef<string | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  /** View whose camera is on screen, for the switch restore (T-185). */
  const viewIdRef = useRef(viewId);

  const cancelTween = useCallback(() => {
    cancelAnimationFrame(tweenRef.current);
    tweenRef.current = 0;
  }, []);

  const animate = useCallback(
    (to: Camera) => {
      cancelTween();
      const from = cameraRef.current;
      if (prefersReducedMotion() || sameCamera(from, to)) {
        cameraRef.current = to;
        setCamera(to);
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = progress(now - start);
        const next = elapsed >= 1 ? to : mixCamera(from, to, easeInOut(elapsed));
        cameraRef.current = next;
        setCamera(next);
        tweenRef.current = elapsed < 1 ? requestAnimationFrame(step) : 0;
      };
      tweenRef.current = requestAnimationFrame(step);
    },
    [cancelTween],
  );

  const setDirect = useCallback(
    (next: Camera) => {
      cancelTween();
      cameraRef.current = next;
      if (frameRef.current) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = 0;
        setCamera(cameraRef.current);
      });
    },
    [cancelTween],
  );

  const fit = useCallback(() => {
    const size = viewportRef.current;
    const current = layoutRef.current;
    if (!size.w || !size.h) return;
    animate(cameraFromFit(fitTransform(current, size, { minScale: ZOOM_MIN })));
  }, [animate]);

  const zoomBy = useCallback(
    (factor: number) => {
      const size = viewportRef.current;
      animate(zoomAt(cameraRef.current, factor, size.w / 2, size.h / 2));
    },
    [animate],
  );

  const skipNextFit = useCallback(() => {
    skipNextFitRef.current = true;
  }, []);

  const placeNode = useCallback(
    (
      key: string,
      px: number,
      py: number,
      pin: (key: string, offset: { x: number; y: number }) => void,
    ) => {
      placeRef.current = { key, px, py, pin, until: performance.now() + PLACE_WAIT_MS };
    },
    [],
  );

  // Measure the canvas so fit and the first camera have real sizes. This runs before
  // paint, so the map never flashes at the top-left corner before the stored camera or
  // the fit is applied. A panel opening or the window resizing shifts the camera by half
  // the difference so the world point in the middle stays in the middle (T-100); no
  // tween, the panel width is already animated in CSS and a dragged panel follows the
  // mouse (K-09).
  useLayoutEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const size = { w: element.clientWidth, h: element.clientHeight };
    let last = size;
    setViewport(size);
    if (!firstCameraRef.current && size.w > 0 && size.h > 0) {
      firstCameraRef.current = true;
      const stored = readCamera(viewId);
      const initial = stored
        ? cameraFor(stored, size)
        : cameraFromFit(fitTransform(layoutRef.current, size, { minScale: ZOOM_MIN }));
      cameraRef.current = initial;
      setCamera(initial);
    }
    const observer = new ResizeObserver(() => {
      const next = { w: element.clientWidth, h: element.clientHeight };
      if (next.w === last.w && next.h === last.h) return;
      const adjusted = adjustForResize(cameraRef.current, last, next);
      last = next;
      cameraRef.current = adjusted;
      setCamera(adjusted);
      setViewport(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [viewId]);

  // A layout change (project folded, filter changed, chat appeared) refits with the
  // 0.4 s tween. Resizing a card skips one refit: the user already placed it.
  const signature = `${layout.width}|${layout.height}|${layout.nodes.length}`;
  useEffect(() => {
    if (!firstCameraRef.current || !viewport.w || !viewport.h) return;
    const previous = lastSignatureRef.current;
    lastSignatureRef.current = signature;
    // A card made by double-clicking the background lands centred under the pointer
    // through a stored drag offset, and the camera stays put (legacy T-073, K-91).
    const place = placeRef.current;
    if (place) {
      const node = layout.nodes.find((item) => item.key === place.key);
      if (node) {
        placeRef.current = null;
        // The offset moves the card, which changes the layout once more: skip that refit.
        skipNextFitRef.current = true;
        place.pin(place.key, offsetToPoint(cameraRef.current, node, place.px, place.py));
        return;
      }
      if (performance.now() < place.until) return;
      placeRef.current = null;
    }
    // Consume the "skip one refit" flag even when the size did not change, so it never
    // leaks into an unrelated layout change later.
    const skip = skipNextFitRef.current;
    skipNextFitRef.current = false;
    if (previous === null || previous === signature) return;
    if (skip) return;
    animate(cameraFromFit(fitTransform(layout, viewport, { minScale: ZOOM_MIN })));
  }, [signature, viewport, layout, animate]);

  // A view switch ("enter project", T-185) restores that view's own camera; the
  // previous view was already written by the [viewId] cleanup above. The layout also
  // changes on a switch, so the automatic refit is skipped for the new view once.
  useEffect(() => {
    if (viewIdRef.current === viewId) return;
    viewIdRef.current = viewId;
    if (!firstCameraRef.current) return;
    const size = viewportRef.current;
    if (!size.w || !size.h) return;
    skipNextFitRef.current = true;
    const stored = readCamera(viewId);
    animate(
      stored
        ? cameraFor(stored, size)
        : cameraFromFit(fitTransform(layoutRef.current, size, { minScale: ZOOM_MIN })),
    );
  }, [viewId, animate]);

  // Wheel: native listener, non-passive, so Ctrl+wheel zooms the canvas instead of the
  // whole Electron page (K-17).
  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      setDirect(
        applyWheel(cameraRef.current, {
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          deltaMode: event.deltaMode,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          px: event.clientX - rect.left,
          py: event.clientY - rect.top,
        }),
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [setDirect]);

  // The camera survives the map unmounting while a chat is open: debounce writes while
  // the wheel is spinning, and flush once on unmount.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!firstCameraRef.current) return;
      writeCamera(viewId, cameraRef.current, viewportRef.current);
    }, CAMERA_SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [camera, viewId]);

  useEffect(() => {
    return () => {
      if (firstCameraRef.current) writeCamera(viewId, cameraRef.current, viewportRef.current);
      cancelAnimationFrame(tweenRef.current);
      cancelAnimationFrame(frameRef.current);
    };
  }, [viewId]);

  return {
    camera,
    viewport,
    canvasRef,
    cameraRef,
    animate,
    setDirect,
    fit,
    zoomBy,
    skipNextFit,
    placeNode,
  };
}
