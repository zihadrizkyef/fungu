import { useMemo } from "react";
import { applyFilters, type MapFilters, type MapProject } from "./model.js";
import { buildMapForest } from "./map-forest.js";

/**
 * The three display forests of the map (split out of `WorkspaceMap.tsx`, 800-line gate):
 *
 * - `forest`: the filtered projects as the upstream `parentId` tree (what gets drawn);
 * - `fullForestByKey`: every branch without the view filters, so archiving a node
 *   (Del, T-242) covers the chats a filter hides too;
 * - `previewByKey`: the drawn branches with finished chats kept (T-244 R8), which a
 *   folded card draws in its mini tree so the bars match "N chat di dalam".
 */
export function useMapForests(projects: readonly MapProject[], filters: MapFilters) {
  const fullForest = useMemo(() => buildMapForest(projects, projects), [projects]);
  const visibleProjects = useMemo(
    () => applyFilters(projects, filters),
    [projects, filters],
  );
  // The visible forest climbs over hidden ancestors through the unfiltered list.
  const forest = useMemo(
    () => buildMapForest(visibleProjects, projects),
    [visibleProjects, projects],
  );
  const previewByKey = useMemo(() => {
    if (filters.showDone) return forest.byKey;
    const withDone = applyFilters(projects, { ...filters, showDone: true });
    return buildMapForest(withDone, projects).byKey;
  }, [filters, forest, projects]);
  /** Owning project of every drawn chat; nested chats need it for the folder chip. */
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
