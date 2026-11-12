/**
 * Camera remembered between sessions, per map view (port of
 * `app/src/renderer/kanvas/kamera-simpan.ts`, T-173).
 *
 * The map unmounts while a chat is open, so the camera cannot live only in React
 * state. `{x, y, k}` is written to `localStorage` together with the canvas size at
 * the time; on restore the camera is shifted by half the size difference so the
 * world point that used to be in the middle stays in the middle (same rule as a
 * panel opening, T-100).
 *
 * Keys are per view: the root view uses the base key, a future "enter project" view
 * (T-185) gets its own key. Pure parsing/serialising; the caller reads and writes
 * storage through the small guarded helpers here.
 */
import { clampZoom, adjustForResize, type Camera } from "./gesture.js";

/** Base `localStorage` key; the root view uses it as-is. */
export const CAMERA_KEY = "fungu:project-map:view";

/** Camera key per view: root uses the base key, a project view adds `:g<id>`. */
export function cameraKey(viewId: string | null): string {
  return viewId === null ? CAMERA_KEY : `${CAMERA_KEY}:g${viewId}`;
}

/** Values outside this range are treated as a corrupt entry. */
const LIMIT = 1_000_000;

/** Camera plus the canvas size it was recorded at. */
export interface StoredCamera extends Camera {
  /** Canvas width (px) when this camera was recorded; 0 for migrated entries. */
  w: number;
  /** Canvas height (px) when this camera was recorded; 0 for migrated entries. */
  h: number;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Read a camera from stored JSON.
 *
 * Also accepts the pre-T-173 shape `{scale, x, y}` that the map used to write, so
 * an existing user's camera is not lost on upgrade. Migrated entries have no size,
 * which means no resize compensation on the first restore.
 */
export function parseCamera(raw: string | null): StoredCamera | null {
  if (raw === null || raw.trim() === "") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Record<string, unknown>;

  const x = finiteNumber(record.x);
  const y = finiteNumber(record.y);
  // Legacy shape: `scale` instead of `k`, no `w`/`h`.
  const hasZoom = finiteNumber(record.k) !== null;
  const k = finiteNumber(record.k) ?? finiteNumber(record.scale);
  const w = finiteNumber(record.w);
  const h = finiteNumber(record.h);
  if (x === null || y === null || k === null) return null;
  // A current entry must carry both dimensions; only the migrated shape may omit them.
  if (hasZoom && (w === null || h === null)) return null;
  if (k <= 0 || (w !== null && w < 0) || (h !== null && h < 0)) return null;
  if (Math.abs(x) > LIMIT || Math.abs(y) > LIMIT) return null;
  return { x, y, k, w: w ?? 0, h: h ?? 0 };
}

/** Text to store; numbers are rounded so the entry stays compact. */
export function serializeCamera(camera: StoredCamera): string {
  return JSON.stringify({
    x: Math.round(camera.x),
    y: Math.round(camera.y),
    k: Number(camera.k.toFixed(4)),
    w: Math.round(camera.w),
    h: Math.round(camera.h),
  });
}

/**
 * Camera for the current viewport. A stored size of 0 means the entry predates the
 * size compensation: keep it as-is, only clamp the zoom to the gesture limits.
 */
export function cameraFor(stored: StoredCamera, viewport: { w: number; h: number }): Camera {
  const shifted =
    stored.w > 0 && stored.h > 0
      ? adjustForResize(stored, { w: stored.w, h: stored.h }, viewport)
      : stored;
  return { x: shifted.x, y: shifted.y, k: clampZoom(shifted.k) };
}

/** Read the stored camera of one view; blocked storage or corrupt text = null. */
export function readCamera(viewId: string | null): StoredCamera | null {
  try {
    if (typeof window === "undefined") return null;
    return parseCamera(window.localStorage.getItem(cameraKey(viewId)));
  } catch {
    return null;
  }
}

/** Persist the camera of one view. A blocked storage is not an error. */
export function writeCamera(
  viewId: string | null,
  camera: Camera,
  viewport: { w: number; h: number },
): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(
      cameraKey(viewId),
      serializeCamera({ x: camera.x, y: camera.y, k: camera.k, w: viewport.w, h: viewport.h }),
    );
  } catch {
    // Storage is blocked: the next session simply fits the map again.
  }
}
