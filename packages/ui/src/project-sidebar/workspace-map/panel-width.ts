/**
 * Width of the "Semua chat" panel column (T-195), ported from the legacy canvas.
 *
 * The legacy `kan-panel` is a flex sibling of the canvas, not an overlay: closed it is
 * 0 px wide, open it is 440 px (`app/src/renderer/kanvas/kanvas.css:380-400`), and its
 * content keeps a fixed 440 px so the rows do not reflow while the column grows.
 * Closing keeps the panel mounted until the 0.4 s transition has played
 * (`Kanvas.tsx:806-811`), then the content leaves the tree.
 *
 * These rules are pure so the sequence is testable without a DOM.
 */

export const MAP_PANEL_WIDTH = 440;
/** Same duration as every map motion (AGENTS.md, K-09). */
export const MAP_PANEL_TRANSITION_MS = 400;
/** Extra wait after the transition before the closing panel is dropped. */
export const MAP_PANEL_RELEASE_MS = MAP_PANEL_TRANSITION_MS + 40;

export interface MapPanelPresence {
  /** Kept in the tree; width may still be 0 while closing. */
  mounted: boolean;
  /** Width target: 440 when true, 0 when false. */
  expanded: boolean;
}

export const PANEL_CLOSED: MapPanelPresence = { mounted: false, expanded: false };
/** Mounted but still at width 0, so the browser has a starting value to animate from. */
export const PANEL_STAGED: MapPanelPresence = { mounted: true, expanded: false };
export const PANEL_OPEN: MapPanelPresence = { mounted: true, expanded: true };

/** Column width in px: the closing panel keeps its slot at 0, not its old width. */
export function panelColumnWidth(expanded: boolean): number {
  return expanded ? MAP_PANEL_WIDTH : 0;
}

/**
 * First stage of opening. A panel that is already mounted (reopened mid-close) can go
 * straight to 440 px: the DOM still carries width 0, so the transition still runs.
 */
export function panelOpening(current: MapPanelPresence): MapPanelPresence {
  return current.mounted ? PANEL_OPEN : PANEL_STAGED;
}

/** Closing collapses first and never unmounts in the same frame. */
export function panelClosing(current: MapPanelPresence): MapPanelPresence {
  return { mounted: current.mounted, expanded: false };
}

/** Delay before the closing panel is dropped; null when there is nothing to release. */
export function panelReleaseDelay(targetOpen: boolean, current: MapPanelPresence): number | null {
  return !targetOpen && current.mounted ? MAP_PANEL_RELEASE_MS : null;
}
