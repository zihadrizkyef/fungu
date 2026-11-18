import type { MapFilters } from "./model.js";

/**
 * Filter rules of the map bar (T-185).
 *
 * The bar itself shows only the two views the user works in ("Butuh kamu", "Fokus
 * hari ini"); the rest of the filters live in the "Tampilan" popover. This module
 * owns what the popover offers, which filters are visible as removable tags, and how
 * toggling works, so the component stays a thin renderer and the rules are testable.
 */

export type MapFilterKey = "attentionOnly" | "pinnedOnly" | "showDone";

/** Default map: everything but finished chats, no narrowing (K-16). */
export const EMPTY_MAP_FILTERS: MapFilters = {
  attentionOnly: false,
  pinnedOnly: false,
  showDone: false,
};

/** Order of the checkable entries inside the "Tampilan" popover. */
export const MAP_VIEW_FILTERS: readonly MapFilterKey[] = [
  "pinnedOnly",
  "showDone",
  "attentionOnly",
];

/**
 * Switches of the "Tampilkan" section in the legacy "Tampilan" popover (T-194).
 *
 * "Butuh kamu" already has its own chip in the bar, so the popover keeps the two
 * display switches the legacy bar had: focus on starred branches and show finished
 * chats. Their subtitles are the legacy `Saklar` descriptions.
 */
export const MAP_VIEW_SWITCHES: readonly MapFilterKey[] = ["pinnedOnly", "showDone"];

/** How many filters deviate from the default; the badge on the "Tampilan" chip. */
export function activeFilterCount(filters: MapFilters): number {
  return activeFilterKeys(filters).length;
}

/**
 * Filters the user can remove from the bar.
 *
 * Only entries that deviate from the default appear, so a fresh map shows no tags.
 * `showDone` appears when finished chats are shown, because that is the state the
 * user just turned on and may want to drop again.
 */
export function activeFilterKeys(filters: MapFilters): MapFilterKey[] {
  const keys: MapFilterKey[] = [];
  if (filters.attentionOnly) keys.push("attentionOnly");
  if (filters.pinnedOnly) keys.push("pinnedOnly");
  if (filters.showDone) keys.push("showDone");
  return keys;
}

/**
 * Filter pills shown inside the map bar (T-243, B6).
 *
 * The legacy bar marks active filters in the bar itself, not in a strip floating over
 * the canvas. "Butuh kamu" is already a pressed chip in the bar, so it gets no extra
 * pill; the other active filters sit next to "Tampilan" with their own ×.
 */
export function barFilterKeys(filters: MapFilters): MapFilterKey[] {
  return activeFilterKeys(filters).filter((key) => key !== "attentionOnly");
}

export function toggleFilter(filters: MapFilters, key: MapFilterKey): MapFilters {
  return { ...filters, [key]: !filters[key] };
}

/** Removing a tag always turns its filter off, never into another state. */
export function clearFilter(filters: MapFilters, key: MapFilterKey): MapFilters {
  return { ...filters, [key]: false };
}

export function isDefaultFilters(filters: MapFilters): boolean {
  return !filters.attentionOnly && !filters.pinnedOnly && !filters.showDone;
}
