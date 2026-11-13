import { EMPTY_MAP_FILTERS } from "./map-filters.js";
import type { MapFilters } from "./model.js";

/**
 * Map view state that must outlive the component (T-191).
 *
 * The map unmounts while a chat is open, so anything held in `useState` is lost when the
 * user comes back. This module keeps it in memory for one app session: the legacy canvas
 * never unmounted and reset its filters on restart, so nothing here touches storage.
 * Camera, layout and expanded projects are persisted elsewhere (`camera.ts`,
 * `layout-store.ts`) and are not part of this.
 */

export interface MapPanelState {
  key: string;
  tab: "active" | "done" | "archived";
}

export interface MapViewState {
  filters: MapFilters;
  /** Project key of the "entered" view; null = the whole map. */
  viewProjectKey: string | null;
  /** "Semua chat" panel: which project and which tab; null = closed. */
  panel: MapPanelState | null;
  selectedKeys: ReadonlySet<string>;
}

function initialState(): MapViewState {
  return {
    filters: EMPTY_MAP_FILTERS,
    viewProjectKey: null,
    panel: null,
    selectedKeys: new Set(),
  };
}

let current: MapViewState = initialState();

export function readViewState<K extends keyof MapViewState>(key: K): MapViewState[K] {
  return current[key];
}

export function writeViewState<K extends keyof MapViewState>(key: K, value: MapViewState[K]): void {
  current = { ...current, [key]: value };
}

/** Back to defaults; used by tests. */
export function resetViewState(): void {
  current = initialState();
}
