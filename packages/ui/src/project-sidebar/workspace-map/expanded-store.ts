import type { MapProject } from "./model.js";

/**
 * Expanded-project keys of the map, mirrored to `localStorage` (T-173/T-194).
 *
 * Stored as the expanded set (not the collapsed one) so a project that appears for
 * the first time starts collapsed: the map opens as an overview of every project
 * instead of one endless list of chats. Moved out of `WorkspaceMap.tsx` in T-194 so
 * the canvas file stays under the architecture limit.
 */

export const EXPANDED_STORAGE_KEY = "fungu:project-map:expanded";

export function readExpanded(): Set<string> {
  try {
    const raw = window.localStorage.getItem(EXPANDED_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? new Set(parsed.filter((key) => typeof key === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

export function persistExpanded(expanded: ReadonlySet<string>): void {
  try {
    window.localStorage.setItem(EXPANDED_STORAGE_KEY, JSON.stringify([...expanded]));
  } catch {
    // ignore
  }
}

/** Projects are collapsed unless the user expanded them. */
export function collapsedKeys(
  projects: readonly MapProject[],
  expanded: ReadonlySet<string>,
): Set<string> {
  return new Set(
    projects.filter((project) => !expanded.has(project.key)).map((project) => project.key),
  );
}

/** Fold the given project keys: collapse them and keep only still-visible keys. */
export function foldKeys(expanded: ReadonlySet<string>, keys: readonly string[]): Set<string> {
  const next = new Set(expanded);
  for (const key of keys) next.delete(key);
  return next;
}
