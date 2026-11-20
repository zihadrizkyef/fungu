/**
 * Canvas gesture rules (port of `app/src/renderer/kanvas/gestur.ts`, K-17/T-173).
 *
 * A trackpad and a mouse report different wheel events, and one rule for both feels
 * wrong. This module turns one wheel event into a camera change:
 * - Ctrl (also a trackpad pinch, which Chromium reports as Ctrl+wheel) zooms around
 *   the pointer;
 * - a mouse wheel pans vertically, Shift+wheel pans horizontally;
 * - a trackpad two-finger swipe pans in any direction.
 *
 * Pure module: no DOM, no React. The caller owns the listener and the animation
 * frame (gestures never go through the tween, K-09).
 */
import { gridScreenSpacing } from "./grid.js";

export interface Camera {
  x: number;
  y: number;
  k: number;
}

/** The part of a WheelEvent the rules need, so the rules stay testable. */
export interface WheelInput {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  shiftKey: boolean;
  /** Pointer position relative to the canvas' top-left corner. */
  px: number;
  py: number;
}

/** Zoom limits from K-17. */
export const ZOOM_MIN = 0.15;
export const ZOOM_MAX = 3;

const DELTA_MODE_PIXEL = 0;
const PIXELS_PER_LINE = 16;
/** Pinch is smooth; a mouse wheel is one coarse click per notch. */
const PINCH_ZOOM_SPEED = 0.01;
const WHEEL_ZOOM_SPEED = 0.0015;

/**
 * Guess where the wheel came from. A mouse wheel usually reports large integer
 * steps and no deltaX (or line mode); a trackpad reports small/fractional deltas
 * and often has deltaX.
 */
export function isMouseWheel(event: Pick<WheelInput, "deltaX" | "deltaY" | "deltaMode">): boolean {
  if (event.deltaMode !== DELTA_MODE_PIXEL) return true;
  return event.deltaX === 0 && Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 50;
}

export function clampZoom(k: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k));
}

/** Zoom while keeping the world point under (px, py) fixed on screen. */
export function zoomAt(camera: Camera, factor: number, px: number, py: number): Camera {
  const k = clampZoom(camera.k * factor);
  const f = k / camera.k;
  return { k, x: px - (px - camera.x) * f, y: py - (py - camera.y) * f };
}

export function panCamera(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x + dx, y: camera.y + dy };
}

/**
 * Drag offset that puts the centre of a freshly created card on the canvas point
 * (px, py) under the current camera (legacy `offsetKeTitik`, `Kanvas.tsx:985-1004`):
 * the card keeps its automatic slot plus this offset, exactly like a dragged card.
 */
export function offsetToPoint(
  camera: Camera,
  card: { x: number; y: number; w: number; h: number },
  px: number,
  py: number,
): { x: number; y: number } {
  const worldX = (px - camera.x) / camera.k;
  const worldY = (py - camera.y) / camera.k;
  return { x: worldX - card.w / 2 - card.x, y: worldY - card.h / 2 - card.y };
}

/** Camera from a `fitTransform` result; the layout model keeps its `{scale,x,y}` shape. */
export function cameraFromFit(fit: { scale: number; x: number; y: number }): Camera {
  return { x: fit.x, y: fit.y, k: fit.scale };
}

/**
 * Camera after the canvas viewport changed size (a panel opened or was dragged
 * wider, or the window was resized): the world point in the middle of the screen
 * stays in the middle, so the content shifts by half the difference (T-100).
 */
export function adjustForResize(
  camera: Camera,
  from: { w: number; h: number },
  to: { w: number; h: number },
): Camera {
  return panCamera(camera, (to.w - from.w) / 2, (to.h - from.h) / 2);
}

/** Apply one wheel event to the camera (port of `terapkanRoda`). */
export function applyWheel(camera: Camera, event: WheelInput): Camera {
  const scale = event.deltaMode === 1 ? PIXELS_PER_LINE : event.deltaMode === 2 ? 800 : 1;
  let dx = event.deltaX * scale;
  let dy = event.deltaY * scale;

  if (event.ctrlKey) {
    const speed = isMouseWheel(event) ? WHEEL_ZOOM_SPEED : PINCH_ZOOM_SPEED;
    return zoomAt(camera, Math.exp(-dy * speed), event.px, event.py);
  }
  // Some platforms already turn Shift+wheel into deltaX, some do not.
  if (event.shiftKey && dx === 0) {
    dx = dy;
    dy = 0;
  }
  return panCamera(camera, -dx, -dy);
}

export interface DotGridStyle {
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
}

/** Fallback dot color for the non-DOM (test) path; the app reads the Fungu token. */
const FALLBACK_DOT_COLOR = "#d6c8b0";

/**
 * Dot color and any size override. The dots are an SVG image, so the real color must
 * be inside the `fill` — a CSS variable cannot reach a background SVG. The Fungu token
 * (`--fungu-dot`, T-187) is read from the root and cached until the theme class or the
 * tweaker's inline variables change, so panning never calls `getComputedStyle`.
 */
let tokenCache: { key: string; color: string; radius: number | null } | null = null;

function dotTokens(): { color: string; radius: number | null } {
  if (typeof document === "undefined") return { color: FALLBACK_DOT_COLOR, radius: null };
  const root = document.documentElement;
  const key = [
    root.className,
    root.style.getPropertyValue("--fungu-dot"),
    root.style.getPropertyValue("--fungu-dot-r"),
  ].join("|");
  if (tokenCache && tokenCache.key === key) return tokenCache;
  const style = getComputedStyle(root);
  const color = style.getPropertyValue("--fungu-dot").trim() || FALLBACK_DOT_COLOR;
  const radius = Number.parseFloat(style.getPropertyValue("--fungu-dot-r"));
  tokenCache = { key, color, radius: Number.isFinite(radius) ? radius : null };
  return tokenCache;
}

let imageCache: { key: string; value: string } | null = null;

/**
 * One background tile with a hard circle. An SVG is used instead of a hard-stop
 * radial gradient because Chromium snaps sub-2px gradients to whole pixels: 0.75 px
 * and 1.55 px rendered as the same single pixel, which made the size slider dead
 * (2026-11-20).
 */
export function dotImageSvg(size: number, radius: number, color: string): string {
  const half = size / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 ${size} ${size}"><circle cx="${half}" cy="${half}" r="${radius}" ` +
    `fill="${color}"/></svg>`
  );
}

function dotImage(size: number, radius: number, color: string): string {
  const key = `${size}|${radius}|${color}`;
  if (imageCache && imageCache.key === key) return imageCache.value;
  const value = `url("data:image/svg+xml,${encodeURIComponent(dotImageSvg(size, radius, color))}")`;
  imageCache = { key, value };
  return value;
}

/**
 * Background dot grid that moves and scales with the camera (port of `gayaTitik`
 * from the legacy `Kanvas.tsx`). The step is the map grid (`GRID_SIZE`, `grid.ts`) —
 * the same step a dragged card snaps to — so the dots mark where a card can come to
 * rest. Spacing doubles while zoomed out so the dots never get closer than 16 px, and
 * the dots themselves shrink a little. The color is the Fungu dot token (T-187), so
 * the grid follows the warm light/dark palette instead of the upstream border token.
 */
export function dotGridStyle(camera: Camera): DotGridStyle {
  const spacing = gridScreenSpacing(camera.k);
  // Kept a little bigger than the legacy 1.1 px so the grid is readable on the cream
  // background (user, 2026-11-20); still shrinks while zoomed out. The temporary
  // tweaker overrides the size through `--fungu-dot-r` until the final value is picked.
  const { color, radius } = dotTokens();
  const dot = radius ?? Math.min(1.6, Math.max(0.7, 1.6 * Math.sqrt(camera.k)));
  return {
    backgroundImage: dotImage(spacing, Math.round(dot * 100) / 100, color),
    backgroundSize: `${spacing}px ${spacing}px`,
    backgroundPosition: `${camera.x}px ${camera.y}px`,
  };
}

// Temporary (2026-11-20): the dot-grid tweaker, removed once the final look is chosen.
if (import.meta.env.DEV && typeof document !== "undefined") {
  void import("./grid-tweaker.js").then((module) => module.mountGridTweaker(dotGridStyle));
}
