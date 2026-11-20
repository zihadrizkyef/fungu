import { setOffset, type LayoutStore } from "./layout-store.js";

/**
 * Freeze the displayed positions of the map across a structural change (T-261).
 *
 * The map lays itself out automatically, then adds the user's stored offsets. A
 * connect/disconnect changes the forest, so the base layout moves every card on
 * that branch — exactly what the user does not want: "posisi node hak prerogatif
 * user". Before the change the caller snapshots the displayed boxes; after the new
 * base layout exists this turns every difference into an offset, leaving every card
 * where the user saw it. Cards that are new keep their stored offset, and cards that
 * disappeared keep theirs for when they come back.
 *
 * Pure module: no React, no DOM.
 */

export interface FrozenBox {
  x: number;
  y: number;
}

export interface FrozenBaseNode {
  key: string;
  x: number;
  y: number;
}

/**
 * Offsets that keep every previously displayed card at its old place.
 *
 * `before` holds the displayed boxes (base + offset) from before the change;
 * `after` the new base layout; `store` the current layout store, whose sizes are
 * preserved (`setOffset` only touches `dx`/`dy`).
 */
export function freezeOffsets(
  before: ReadonlyMap<string, FrozenBox>,
  after: readonly FrozenBaseNode[],
  store: LayoutStore,
): LayoutStore {
  let next = store;
  for (const node of after) {
    const box = before.get(node.key);
    if (!box) continue;
    next = setOffset(next, node.key, { x: box.x - node.x, y: box.y - node.y });
  }
  return next;
}
