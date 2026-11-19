/**
 * Empty-canvas card of the map (T-195), ported from the legacy `kan-kosong`.
 *
 * The legacy canvas showed one card with an icon, a title, a sentence and a button
 * (`Kanvas.tsx:1452-1481`). Which card appears depends on why the canvas is empty:
 * a filter is hiding everything (with a special case for "Fokus hari ini", the
 * starred-branch filter) or there is simply no project yet. The rule lives here so
 * the component only renders and the choice is testable.
 */

import type { MapFilters } from "./model.js";

export type MapEmptyVariant = "focus" | "filtered" | "first-project";

/** What the CTA does; the owner maps it to a real action. */
export type MapEmptyAction = "disable-focus" | "clear-filters" | "create-project";

export interface MapEmptyView {
  variant: MapEmptyVariant;
  action: MapEmptyAction;
}

/**
 * Which empty card to show, or null when the canvas has something to draw.
 *
 * `projects` is the scoped project count before filters (one project while the map
 * is "inside" a project, the whole directory otherwise) and `visible` is the number
 * of top-level branches still drawn after `applyFilters` — projects plus the
 * synthetic Fungu groups, since a free group node also fills the canvas. A project is
 * never removed by "hide finished", so a positive project count with nothing visible
 * means a narrowing filter. Focus is checked first because its CTA turns off exactly
 * that one filter, as the legacy card said.
 */
export function mapEmptyView(input: {
  projects: number;
  visible: number;
  filters: Pick<MapFilters, "pinnedOnly" | "attentionOnly" | "showDone">;
}): MapEmptyView | null {
  if (input.visible > 0) return null;
  if (input.projects > 0) {
    if (input.filters.pinnedOnly) return { variant: "focus", action: "disable-focus" };
    return { variant: "filtered", action: "clear-filters" };
  }
  return { variant: "first-project", action: "create-project" };
}
