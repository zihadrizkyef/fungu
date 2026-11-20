import { MAP_WIRE_ARROW_GAP, type MapEdge, type MapNode } from "./model.js";

/**
 * Viewport culling for the project map (T-186).
 *
 * The map draws every node of the layout, and a busy tree easily holds a thousand
 * cards and wires. Only the cards that can be seen (plus a margin, so a card is
 * already drawn before it scrolls in) need to exist in the DOM; the rest are pure
 * layout numbers.
 *
 * The rules are pure: no React, no DOM, unit-tested in `viewport.test.ts`. The
 * camera is the same `{x, y, k}` the world layer uses
 * (`translate3d(x, y, 0) scale(k)`), so the visible rectangle in world coordinates
 * is the inverse of that transform.
 */

export interface MapCameraBox {
  x: number;
  y: number;
  k: number;
}

export interface MapViewport {
  w: number;
  h: number;
}

/** World-space rectangle: `x`/`y` are its top-left corner. */
export interface MapRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Anything the culling needs from a card: its world box. */
export type MapBox = Pick<MapRect, "x" | "y" | "w" | "h">;

/**
 * How far outside the canvas a card is still drawn, in screen pixels.
 *
 * On a 60 fps pan a card can cross 240 px between two frames only at absurd speed;
 * rendering this ring means a card is already there when it scrolls into view, so
 * panning does not reveal empty space. Culling beyond it still drops the vast
 * majority of a large map.
 */
export const MAP_CULL_MARGIN = 240;

/**
 * Visible rectangle in world coordinates, or null while the canvas has no size
 * (before the first measure) — callers then keep every node instead of hiding all.
 */
export function mapCullRect(
  camera: MapCameraBox,
  viewport: MapViewport,
  margin = MAP_CULL_MARGIN,
): MapRect | null {
  if (!(viewport.w > 0) || !(viewport.h > 0)) return null;
  const k = Number.isFinite(camera.k) && camera.k > 0 ? camera.k : 1;
  // `0 - x` instead of `-x` so a zero camera never leaks `-0` into the rect.
  return {
    x: (0 - camera.x - margin) / k,
    y: (0 - camera.y - margin) / k,
    w: (viewport.w + margin * 2) / k,
    h: (viewport.h + margin * 2) / k,
  };
}

/** Half-open overlap test; a zero-size box never overlaps anything. */
export function rectsIntersect(a: MapBox, b: MapBox): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Cards to draw: inside the cull rectangle, or explicitly kept (selection, drag, rename). */
export function visibleCards(
  nodes: readonly MapNode[],
  rect: MapRect | null,
  keep?: ReadonlySet<string>,
): MapNode[] {
  if (!rect) return nodes.slice();
  return nodes.filter((node) => (keep?.has(node.key) ?? false) || rectsIntersect(node, rect));
}

/**
 * Bounding box of one wire, from the parent's right edge to the child's left edge
 * (sideways) or from the parent's bottom edge to the child's top edge ("bagan").
 *
 * The cubic in `wirePath` has both control points between its endpoints, so the
 * curve never leaves this box; a wire is drawn exactly when its box can be seen.
 */
export function wireBounds(
  from: Pick<MapBox, "x" | "y" | "w" | "h">,
  to: Pick<MapBox, "x" | "y" | "w" | "h">,
  side: "h" | "v" = "h",
): MapRect {
  const startX = side === "v" ? from.x + from.w / 2 : from.x + from.w;
  const startY = side === "v" ? from.y + from.h : from.y + from.h / 2;
  const endX = side === "v" ? to.x + to.w / 2 : to.x - MAP_WIRE_ARROW_GAP;
  const endY = side === "v" ? to.y - MAP_WIRE_ARROW_GAP : to.y + to.h / 2;
  return {
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    w: Math.abs(endX - startX),
    h: Math.abs(endY - startY),
  };
}

/**
 * Wires worth drawing: those whose own box meets the cull rectangle. A wire stays
 * when either end card is visible or when it merely crosses the screen on its way
 * to a card far outside, so a visible connection never disappears.
 */
export function visibleWires(
  edges: readonly MapEdge[],
  boxes: ReadonlyMap<string, MapBox>,
  rect: MapRect | null,
): MapEdge[] {
  return edges.filter((edge) => {
    const from = boxes.get(edge.from);
    const to = boxes.get(edge.to);
    if (!from || !to) return false;
    return rect ? rectsIntersect(wireBounds(from, to, edge.side), rect) : true;
  });
}
