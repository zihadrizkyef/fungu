/**
 * Canvas animation (K-09, port of `app/src/renderer/kanvas/animasi.ts`, T-173).
 *
 * Pure easing and interpolation; gestures and node dragging never go through here.
 * The caller runs the `requestAnimationFrame` loop so the camera state stays in one
 * place.
 */
import type { Camera } from "./gesture.js";

/** Every layout move lasts about 0.4 s, same as the mockup. */
export const DURATION_MS = 400;

/** Ease in-out cubic, same as the mockup's `ease`. */
export function easeInOut(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/** How far the animation has progressed (0..1); a zero duration is already done. */
export function progress(elapsed: number, duration: number = DURATION_MS): number {
  return duration <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / duration));
}

/** Camera between `a` and `b`; zoom is interpolated geometrically so it feels even. */
export function mixCamera(a: Camera, b: Camera, t: number): Camera {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    k: a.k * Math.pow(b.k / a.k, t),
  };
}

export function sameCamera(a: Camera, b: Camera): boolean {
  return a.x === b.x && a.y === b.y && a.k === b.k;
}

/** True when the OS asks for reduced motion; camera changes then jump directly. */
export function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch {
    return false;
  }
}
