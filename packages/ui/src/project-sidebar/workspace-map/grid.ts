/**
 * Map grid: one world-pixel step shared by the dot background and the snapping of
 * dragged cards, so a card always comes to rest on a dot intersection.
 *
 * The dots are a CSS background (`dotGridStyle` in `gesture.ts`), not DOM nodes. While
 * zoomed far out the step doubles so the dots never sit closer than `MIN_SCREEN_SPACING`
 * px; snapping uses that same doubled step (`gridWorldStep`), so a card lands on a dot
 * the user can actually see, at every zoom level.
 *
 * Pure module: no DOM, no React.
 */
import type { Offset } from "./drag.js";

/** Base world pixels between two grid dots; also the closest snapping step. */
export const GRID_SIZE = 32;

/** Screen pixels a dot gap may not go below; below this the step doubles. */
const MIN_SCREEN_SPACING = 16;

/** Nearest grid line on one axis. */
export function snapValue(value: number, grid: number = GRID_SIZE): number {
  return Math.round(value / grid) * grid;
}

/**
 * Offset that puts the card's top-left corner on a grid intersection. `base` is the
 * automatic layout spot and `offset` the raw drag offset, so the returned offset keeps
 * `base.x + x` and `base.y + y` on multiples of `grid` even when the automatic layout
 * itself is off-grid.
 */
export function snapOffset(
  base: { x: number; y: number },
  offset: Offset,
  grid: number = GRID_SIZE,
): Offset {
  return {
    x: snapValue(base.x + offset.x, grid) - base.x,
    y: snapValue(base.y + offset.y, grid) - base.y,
  };
}

/**
 * World step between two dots at zoom `k`: `GRID_SIZE` doubled while the on-screen gap
 * would fall below 16 px. This is the step a dragged card snaps to, so the snap points
 * are exactly the dots that are drawn.
 */
export function gridWorldStep(k: number, grid: number = GRID_SIZE): number {
  let step = grid;
  while (step * k < MIN_SCREEN_SPACING) step *= 2;
  return step;
}

/** Screen distance between two dots at zoom `k`. */
export function gridScreenSpacing(k: number, grid: number = GRID_SIZE): number {
  return gridWorldStep(k, grid) * k;
}
