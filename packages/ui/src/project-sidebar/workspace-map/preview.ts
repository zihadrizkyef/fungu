import type { MapTask, MapTaskStatus } from "./model.js";

/**
 * Mini preview geometry for a folded project card (T-183).
 *
 * The legacy canvas drew a scaled-down copy of the group's contents. The fork's map has a
 * single chat column per project, so the preview is a column of rounded bars, urgent chats
 * first (the tasks arrive already sorted by `compareTasks`). Pure: no React, no DOM.
 */

/** Bars drawn before the preview stops; the caption still carries the full count. */
export const PREVIEW_MAX_BARS = 6;
const BAR_HEIGHT = 12;
const BAR_GAP = 6;

export interface PreviewBar {
  key: string;
  status: MapTaskStatus;
  y: number;
  h: number;
}

export interface PreviewLayout {
  width: number;
  height: number;
  /** Scale applied to the natural geometry; bar coordinates are already scaled. */
  scale: number;
  bars: PreviewBar[];
}

export function previewLayout(
  tasks: readonly MapTask[],
  options: { maxWidth?: number; maxHeight?: number; limit?: number } = {},
): PreviewLayout {
  const maxWidth = options.maxWidth ?? 212;
  const maxHeight = options.maxHeight ?? 46;
  const limit = options.limit ?? PREVIEW_MAX_BARS;
  const shown = tasks.slice(0, Math.max(0, limit));
  const count = shown.length;
  if (count === 0 || maxWidth <= 0 || maxHeight <= 0) {
    return { width: 0, height: 0, scale: 1, bars: [] };
  }
  const naturalHeight = count * BAR_HEIGHT + (count - 1) * BAR_GAP;
  const scale = Math.min(1, maxHeight / naturalHeight);
  return {
    width: maxWidth * scale,
    height: naturalHeight * scale,
    scale,
    bars: shown.map((task, index) => ({
      key: task.id,
      status: task.status,
      y: index * (BAR_HEIGHT + BAR_GAP) * scale,
      h: BAR_HEIGHT * scale,
    })),
  };
}
