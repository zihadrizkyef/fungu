import type {
  ProjectAvailability,
  ProjectTree,
  VirtualProject,
} from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";

/**
 * Project dialogs opened from the map (T-181).
 *
 * The left sidebar that used to own `ProjectCreation`/`ProjectEditor` is gone since
 * T-179, so the map is the only door left: the toolbar creates a project and the card
 * action edits one. This module holds the request shape and the two lookups, so the
 * React wiring in `useMapProjectDialogs.tsx` stays thin and the rules stay testable.
 *
 * Pure module: no React, no DOM.
 */

/** What the map asked the project dialog to show. */
export type MapProjectDialogRequest = { kind: "create" } | { kind: "edit"; key: string };

/**
 * Upstream project behind a map card.
 *
 * The map key carries the host id (`projectKey()`), so a remote project with the same
 * id as a local one still resolves to its own row. Deleted rows never resolve: the map
 * does not draw them and the editor must not open on a removed project.
 */
export function findEditableProject(tree: ProjectTree, key: string): VirtualProject | null {
  if (!key) return null;
  return tree.projects.find((project) => !project.deleted && projectKey(project) === key) ?? null;
}

/**
 * Parent choices for the editor's folder list: projects without an open workspace
 * entry, exactly like the sidebar passed them. An attached project cannot host a
 * folder selection, and offering it would fail on save. Deleted rows are skipped for
 * the same reason the map does not draw them.
 */
export function projectParentOptions(
  tree: ProjectTree,
  availability?: ReadonlyMap<string, ProjectAvailability>,
): VirtualProject[] {
  return tree.projects.filter(
    (project) => !project.deleted && !availability?.get(projectKey(project))?.entryId,
  );
}
