import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { applyStore, clearAllOffsets, type LayoutStore } from "./layout-store.js";
import {
  positionOrder,
  readArrange,
  writeArrange,
  type MapArrange,
  type MapTidyShape,
} from "./arrange-store.js";
import { layoutMap, type MapBranch } from "./map-forest.js";
import type { MapCardSize, MapProject } from "./model.js";

/**
 * Display layout of the map (T-262): card sizes, the tidy shape with its stored
 * sibling order, the automatic layout, and the drag offsets on top.
 *
 * Pulled out of `WorkspaceMap.tsx` (architecture line cap) with the tidy action:
 * "Rapikan posisi" reads the order off the current canvas boxes, stores the shape
 * and drops every drag offset, so the layout engine itself produces the tidy
 * arrangement instead of the old data order.
 */
export function useMapLayout({
  roots,
  expanded,
  layoutStore,
  setLayoutStore,
  tokens,
  drafts,
  projects,
  previews,
  showDone,
  entered,
}: {
  roots: readonly MapBranch[];
  expanded: ReadonlySet<string>;
  layoutStore: LayoutStore;
  setLayoutStore: Dispatch<SetStateAction<LayoutStore>>;
  tokens?: ReadonlyMap<string, number>;
  drafts: ReadonlyMap<string, number>;
  projects: ReadonlyMap<string, MapProject>;
  previews: ReadonlyMap<string, MapBranch>;
  showDone: boolean;
  /** The map shows one entered branch instead of the whole forest. */
  entered: boolean;
}): {
  arrange: MapArrange;
  layout: ReturnType<typeof layoutMap>;
  baseNodeByKey: Map<string, ReturnType<typeof layoutMap>["nodes"][number]>;
  displayLayout: ReturnType<typeof layoutMap>;
  displayNodeByKey: Map<string, ReturnType<typeof layoutMap>["nodes"][number]>;
  tidy(shape: MapTidyShape): void;
} {
  const [arrange, setArrange] = useState<MapArrange>(readArrange);

  // The tidy shape and the order it captured are display state too.
  useEffect(() => {
    writeArrange(arrange);
  }, [arrange]);

  /** Explicit card sizes from the layout store; a side the user never set stays automatic. */
  const cardSizes = useMemo(() => {
    const sizes = new Map<string, MapCardSize>();
    for (const [key, entry] of Object.entries(layoutStore)) {
      if (entry.w === undefined && entry.h === undefined) continue;
      sizes.set(key, { w: entry.w, h: entry.h });
    }
    return sizes;
  }, [layoutStore]);

  const layout = useMemo(
    () =>
      layoutMap(roots, expanded, cardSizes, {
        tokens,
        drafts,
        projects,
        previewBranches: previews,
        showDone,
        direction: arrange.shape === "bagan" ? "down" : "right",
        childAnchor: arrange.shape === "akar" ? "after" : "center",
        childOrder: arrange.order,
      }),
    [roots, expanded, cardSizes, tokens, drafts, projects, previews, showDone, arrange],
  );
  const baseNodeByKey = useMemo(
    () => new Map(layout.nodes.map((node) => [node.key, node])),
    [layout],
  );
  const displayLayout = useMemo(() => applyStore(layout, layoutStore), [layout, layoutStore]);
  const displayNodeByKey = useMemo(
    () => new Map(displayLayout.nodes.map((node) => [node.key, node])),
    [displayLayout],
  );

  const tidy = useCallback(
    (shape: MapTidyShape) => {
      const captured = positionOrder(roots, displayNodeByKey, shape);
      // Inside an entered branch the captured top level is only that card; keeping the
      // stored top-level order leaves the projects outside the view as they were.
      if (entered) captured.delete("");
      const order = new Map(arrange.order);
      for (const [key, value] of captured) order.set(key, value);
      setArrange({ shape, order });
      setLayoutStore((store) => clearAllOffsets(store));
    },
    [roots, displayNodeByKey, entered, arrange.order, setLayoutStore],
  );

  return { arrange, layout, baseNodeByKey, displayLayout, displayNodeByKey, tidy };
}
