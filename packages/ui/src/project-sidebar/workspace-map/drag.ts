/**
 * Node dragging (port of `app/src/renderer/kanvas/seret-node.ts`, T-061/T-173).
 *
 * A press becomes a drag only after the pointer moved more than a few pixels, so a
 * normal click still selects. The offset is relative to the computed layout and is
 * stored per node in the Fungu layout store, never in an upstream table.
 *
 * Pure module: no DOM, no React.
 */
import type { MapLayout, MapNode } from "./model.js";

/** Offset from the automatic layout position, in world pixels. */
export interface Offset {
  x: number;
  y: number;
}

/** Screen distance (px) a press must travel before it counts as a drag (like the mockup). */
export const DRAG_THRESHOLD_PX = 3;

export function passesThreshold(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > DRAG_THRESHOLD_PX;
}

/** New offset: start offset plus the pointer movement (screen px) divided by zoom. */
export function computeOffset(
  start: Offset,
  screenDx: number,
  screenDy: number,
  zoom: number,
): Offset {
  return { x: start.x + screenDx / zoom, y: start.y + screenDy / zoom };
}

/** Rounded to 0.1 px so stored values stay tidy. */
export function roundOffset(offset: Offset): Offset {
  return { x: Math.round(offset.x * 10) / 10, y: Math.round(offset.y * 10) / 10 };
}

/** An offset that actually moves a node; zero means the node sits on its layout spot. */
export function hasOffset(offset: Offset): boolean {
  return offset.x !== 0 || offset.y !== 0;
}

/**
 * Shift the boxes of the nodes that have an offset; children do not follow (the
 * mockup moves one card at a time), but wires do because they read the boxes.
 *
 * Total layout width/height stay from the base layout, exactly like the legacy
 * `terapkanGeser`: fitting the camera must not jump after every drag.
 */
export function applyNodeOffsets(
  layout: MapLayout,
  offsets: ReadonlyMap<string, Offset>,
): MapLayout {
  if (offsets.size === 0) return layout;
  let changed = false;
  const nodes = layout.nodes.map((node): MapNode => {
    const offset = offsets.get(node.key);
    if (!offset || !hasOffset(offset)) return node;
    changed = true;
    return { ...node, x: node.x + offset.x, y: node.y + offset.y };
  });
  return changed ? { ...layout, nodes } : layout;
}
