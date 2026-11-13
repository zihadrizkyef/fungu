/**
 * Card resizing with the mouse (port of `app/src/renderer/kanvas/ukuran-node.ts`,
 * T-092/T-173).
 *
 * Eight invisible handles (four edges, four corners) change the box. The edge or
 * corner being dragged moves; the opposite side stays put. Width never drops below
 * `MIN_CARD_WIDTH`; height never drops below the card's content height (and never
 * below `MIN_CARD_HEIGHT`, the legacy 190×70 floor, T-192). A
 * double-click on the bottom-right corner resets the size (the caller owns that
 * gesture timing because the pointer is captured).
 *
 * Pure module: no DOM, no React.
 */
import { MIN_CARD_HEIGHT, MIN_CARD_WIDTH } from "./card-size.js";
import type { Offset } from "./drag.js";

export { MIN_CARD_HEIGHT, MIN_CARD_WIDTH };

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Eight handles: four edges and four corners. */
export const RESIZE_SIDES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const;
export type ResizeSide = (typeof RESIZE_SIDES)[number];

export function isResizeSide(value: unknown): value is ResizeSide {
  return typeof value === "string" && (RESIZE_SIDES as readonly string[]).includes(value);
}

export interface ResizeResult {
  /** New box in world coordinates. */
  box: Box;
  /** Height worth storing; null = follow the content height. */
  height: number | null;
}

/**
 * New box when `side` is dragged by (dx, dy) world pixels.
 *
 * `configuredHeight` is a height the user set earlier; it survives width-only
 * drags but is dropped once it no longer exceeds the content height.
 */
export function resizeBox(
  start: Box,
  side: ResizeSide,
  dx: number,
  dy: number,
  configuredHeight: number | null,
  contentHeight: (width: number) => number,
  minHeight: number = MIN_CARD_HEIGHT,
): ResizeResult {
  let { x, w } = start;
  if (side.includes("e")) w = Math.max(MIN_CARD_WIDTH, Math.round(start.w + dx));
  if (side.includes("w")) {
    w = Math.max(MIN_CARD_WIDTH, Math.round(start.w - dx));
    x = start.x + start.w - w;
  }
  const content = Math.max(minHeight, contentHeight(w));
  let y = start.y;
  let h: number;
  let height: number | null;
  if (side.includes("s")) {
    h = Math.max(content, Math.round(start.h + dy));
    height = h > content ? h : null;
  } else if (side.includes("n")) {
    h = Math.max(content, Math.round(start.h - dy));
    y = start.y + start.h - h;
    height = h > content ? h : null;
  } else {
    // Width only: height follows the new content height, but a height the user set
    // earlier is kept while it is still taller than the content.
    height = configuredHeight !== null && configuredHeight > content ? configuredHeight : null;
    h = Math.max(content, configuredHeight ?? 0);
  }
  return { box: { x, y, w, h }, height };
}

/** Offset that keeps a resized box where the user left it, relative to its layout box. */
export function resizeOffset(base: Box, box: Box): Offset {
  return { x: box.x - base.x, y: box.y - base.y };
}
