import { useMemo } from "react";
import { applyFilters, type MapFilters, type MapProject } from "./model.js";
import { buildMapForest, starredBranches } from "./map-forest.js";
import type { MapGroupState } from "./group-store.js";

/**
 * The three display forests of the map (split out of `WorkspaceMap.tsx`, 800-line gate):
 *
 * - `forest`: the filtered projects organised by the Fungu groups (what gets drawn);
 * - `fullForestByKey`: every branch without the view filters, so archiving a project
 *   or group (Del, T-242) covers the chats a filter hides too;
 * - `previewByKey`: the drawn branches with finished chats kept (T-244 R8), which a
 *   folded card draws in its mini tree so the bars match "N chat di dalam".
 *
 * Starred groups (T-244 B8) widen "Fokus hari ini": their chats and projects stay.
 */
export function useMapForests(
  projects: readonly MapProject[],
  filters: MapFilters,
  groupState: MapGroupState,
) {
  const fullForest = useMemo(
    () => buildMapForest(projects, projects, groupState),
    [projects, groupState],
  );
  const starred = useMemo(() => starredBranches(fullForest.roots), [fullForest]);
  const visibleProjects = useMemo(
    () => applyFilters(projects, filters, starred),
    [projects, filters, starred],
  );
  const forest = useMemo(
    () => buildMapForest(visibleProjects, projects, groupState),
    [visibleProjects, projects, groupState],
  );
  const previewByKey = useMemo(() => {
    if (filters.showDone) return forest.byKey;
    const withDone = applyFilters(projects, { ...filters, showDone: true }, starred);
    return buildMapForest(withDone, projects, groupState).byKey;
  }, [filters, forest, projects, starred, groupState]);
  /** Owning project of every drawn chat; group-nested chats need it for the folder chip. */
  const projectByKey = useMemo(
    () => new Map(visibleProjects.map((project) => [project.key, project])),
    [visibleProjects],
  );
  return {
    visibleProjects,
    forest,
    fullForestByKey: fullForest.byKey,
    previewByKey,
    projectByKey,
  };
}
