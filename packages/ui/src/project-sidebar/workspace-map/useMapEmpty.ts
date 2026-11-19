import { useCallback, useMemo } from "react";
import type { MapFilters } from "./model.js";
import { EMPTY_MAP_FILTERS } from "./map-filters.js";
import { mapEmptyView, type MapEmptyView } from "./map-empty.js";

/**
 * The empty-canvas card of the map (T-195), which state it shows and what its one
 * button does. While a branch is entered (project or group, T-174) the canvas never
 * counts as empty — the entered card itself is on screen, exactly like the legacy
 * single-project view. `visibleCount` is every top-level branch the forest draws
 * (projects *and* synthetic groups), so a free node on an otherwise project-less
 * map keeps the card away — the node the user created is right there.
 */
export function useMapEmpty({
  entered,
  projectCount,
  visibleCount,
  filters,
  setFilters,
  openCreate,
}: {
  entered: boolean;
  projectCount: number;
  /** Top-level branches drawn after the filters: projects plus synthetic groups. */
  visibleCount: number;
  filters: MapFilters;
  setFilters(filters: MapFilters): void;
  openCreate(): void;
}): { emptyView: MapEmptyView | null; runEmptyAction(): void } {
  const emptyView = useMemo(
    () =>
      entered
        ? null
        : mapEmptyView({
            projects: projectCount,
            visible: visibleCount,
            filters,
          }),
    [entered, projectCount, visibleCount, filters],
  );
  const runEmptyAction = useCallback(() => {
    switch (emptyView?.action) {
      case "disable-focus":
        setFilters({ ...filters, pinnedOnly: false });
        return;
      case "clear-filters":
        setFilters({ ...EMPTY_MAP_FILTERS });
        return;
      case "create-project":
        openCreate();
        return;
      default:
        return;
    }
  }, [emptyView, filters, setFilters, openCreate]);
  return { emptyView, runEmptyAction };
}
