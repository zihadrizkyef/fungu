import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { freezeOffsets, type FrozenBox } from "./freeze.js";
import type { LayoutStore } from "./layout-store.js";
import type { MapNode } from "./model.js";

/**
 * "Positions belong to the user" (T-261): run a structural change (connect or
 * disconnect a node) without letting the automatic layout move any card.
 *
 * The caller snapshots the displayed boxes right before changing the forest and
 * hands them to `scheduleFreeze` together with the state updates. In the layout
 * effect — before paint — the new base layout is compared with the snapshot and the
 * difference becomes stored offsets (`freeze.ts`). The cards never visibly jump and
 * the new positions stay frozen for later renders.
 */
export function useMapFreeze({
  layout,
  displayNodeByKey,
  updateLayoutStore,
}: {
  /** Base layout after the change (no offsets). */
  layout: { nodes: readonly MapNode[] };
  /** Displayed boxes (base + offsets) before the change. */
  displayNodeByKey: ReadonlyMap<string, MapNode>;
  updateLayoutStore(updater: (store: LayoutStore) => LayoutStore): void;
}) {
  const [tick, setTick] = useState(0);
  const pendingRef = useRef<Map<string, FrozenBox> | null>(null);

  const snapshotPositions = useCallback((): Map<string, FrozenBox> => {
    const snapshot = new Map<string, FrozenBox>();
    for (const [key, node] of displayNodeByKey) snapshot.set(key, { x: node.x, y: node.y });
    return snapshot;
  }, [displayNodeByKey]);

  const scheduleFreeze = useCallback((snapshot: Map<string, FrozenBox>) => {
    pendingRef.current = snapshot;
    setTick((current) => current + 1);
  }, []);

  useLayoutEffect(() => {
    const snapshot = pendingRef.current;
    if (!snapshot) return;
    pendingRef.current = null;
    updateLayoutStore((store) => freezeOffsets(snapshot, layout.nodes, store));
  }, [tick, layout, updateLayoutStore]);

  return { snapshotPositions, scheduleFreeze };
}
