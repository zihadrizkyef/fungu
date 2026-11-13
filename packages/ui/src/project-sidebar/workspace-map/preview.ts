import type { MapTask, MapTaskStatus } from "./model.js";

/**
 * Mini tree preview for a folded project card (T-193).
 *
 * Port of the legacy `PratinjauMini`: "a canvas inside the canvas". The project is a
 * bar on the left, its chats a column of bars on the right, joined by curves like the
 * real wires, all scaled to fit a 212×70 box. Urgent chats come first (the tasks arrive
 * sorted by `compareTasks`). Pure: no React, no DOM.
 */

/** Chats drawn before the preview stops; the caption still carries the full count. */
export const PREVIEW_MAX_BARS = 6;
/** Box the preview is scaled into, like the legacy mock-up. */
export const PREVIEW_MAX_WIDTH = 212;
export const PREVIEW_MAX_HEIGHT = 70;

const CHAT_W = 90;
const CHAT_H = 16;
const CHAT_GAP = 8;
const PROJECT_W = 90;
const PROJECT_H = 26;
const COLUMN_GAP = 44;

export interface PreviewBar {
  key: string;
  /** Status color of a chat bar; null for the project bar (neutral group color). */
  status: MapTaskStatus | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PreviewWire {
  key: string;
  d: string;
}

export interface PreviewLayout {
  /** Natural geometry size: the SVG `viewBox`. */
  naturalWidth: number;
  naturalHeight: number;
  /** Rendered size after scaling into the box. */
  width: number;
  height: number;
  scale: number;
  bars: PreviewBar[];
  wires: PreviewWire[];
}

const EMPTY: PreviewLayout = {
  naturalWidth: 0,
  naturalHeight: 0,
  width: 0,
  height: 0,
  scale: 1,
  bars: [],
  wires: [],
};

export function previewLayout(
  tasks: readonly MapTask[],
  options: { maxWidth?: number; maxHeight?: number; limit?: number } = {},
): PreviewLayout {
  const maxWidth = options.maxWidth ?? PREVIEW_MAX_WIDTH;
  const maxHeight = options.maxHeight ?? PREVIEW_MAX_HEIGHT;
  const shown = tasks.slice(0, Math.max(0, options.limit ?? PREVIEW_MAX_BARS));
  const count = shown.length;
  if (count === 0 || maxWidth <= 0 || maxHeight <= 0) return EMPTY;

  const span = count * CHAT_H + (count - 1) * CHAT_GAP;
  const naturalHeight = Math.max(span, PROJECT_H);
  const naturalWidth = PROJECT_W + COLUMN_GAP + CHAT_W;
  // The project bar is centred on its chats, like a parent card on the real map.
  const bars: PreviewBar[] = [
    {
      key: "project",
      status: null,
      x: 0,
      y: (naturalHeight - PROJECT_H) / 2,
      w: PROJECT_W,
      h: PROJECT_H,
    },
  ];
  const wires: PreviewWire[] = [];
  const top = (naturalHeight - span) / 2;
  const startX = PROJECT_W;
  const startY = naturalHeight / 2;
  const endX = PROJECT_W + COLUMN_GAP;
  const half = (endX - startX) / 2;
  shown.forEach((task, index) => {
    const y = top + index * (CHAT_H + CHAT_GAP);
    bars.push({ key: task.id, status: task.status, x: endX, y, w: CHAT_W, h: CHAT_H });
    const endY = y + CHAT_H / 2;
    wires.push({
      key: task.id,
      d: `M${startX},${startY} C${startX + half},${startY} ${endX - half},${endY} ${endX},${endY}`,
    });
  });

  const scale = Math.min(maxWidth / naturalWidth, maxHeight / naturalHeight);
  return {
    naturalWidth,
    naturalHeight,
    width: naturalWidth * scale,
    height: naturalHeight * scale,
    scale,
    bars,
    wires,
  };
}
