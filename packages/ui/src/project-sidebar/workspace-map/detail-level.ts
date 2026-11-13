/**
 * Level of detail of the project map (T-186).
 *
 * The legacy canvas had no level of detail: it drew every card with every part and
 * relied on a hard cap of eight chats per project (`BATAS_CHAT`). That cap stays,
 * but a map with a hundred projects still means a thousand cards, so while the user
 * is zoomed out the expensive parts of a card are skipped:
 *
 * - the mini tree inside a folded project card (an SVG with bars and curves),
 * - the token and folder chips,
 * - the chat detail and draft rows,
 * - the hover action icons.
 *
 * The card keeps its size in every level (the layout is computed once, from the
 * content), so switching levels never re-lays-out the map or makes cards jump; the
 * hidden rows simply leave empty space, which is invisible at a zoom where a card is
 * only a few dozen pixels wide.
 *
 * Pure: the thresholds and the resulting flags are unit-tested in
 * `detail-level.test.ts`.
 */

export type MapDetailLevel = "full" | "compact" | "minimal";

/** At or above this scale every part of a card is drawn. */
export const DETAIL_FULL_SCALE = 0.6;
/** At or above this scale the card keeps its shapes (pill, time) but drops the costly detail. */
export const DETAIL_COMPACT_SCALE = 0.35;

/** What a card still draws, derived from the zoom level. */
export interface MapDetail {
  /** Mini tree inside a folded project card. */
  preview: boolean;
  /** Token and folder chips. */
  chips: boolean;
  /** Chat detail (error/goal) and draft rows. */
  rows: boolean;
  /** Hover action icons (new chat, focus, archive, delete). */
  hoverActions: boolean;
  /** Relative time in the chat info row. */
  time: boolean;
}

/** Zoomed-out level: only what one glance can still read. */
export function detailLevel(scale: number): MapDetailLevel {
  if (!Number.isFinite(scale)) return "minimal";
  if (scale >= DETAIL_FULL_SCALE) return "full";
  if (scale >= DETAIL_COMPACT_SCALE) return "compact";
  return "minimal";
}

const FULL: MapDetail = Object.freeze({
  preview: true,
  chips: true,
  rows: true,
  hoverActions: true,
  time: true,
});

const COMPACT: MapDetail = Object.freeze({
  preview: false,
  chips: false,
  rows: false,
  hoverActions: false,
  time: true,
});

const MINIMAL: MapDetail = Object.freeze({
  preview: false,
  chips: false,
  rows: false,
  hoverActions: false,
  time: false,
});

/** Flags for one level; the objects are frozen, so card props keep their identity. */
export function detailFlags(level: MapDetailLevel): MapDetail {
  if (level === "full") return FULL;
  if (level === "compact") return COMPACT;
  return MINIMAL;
}
