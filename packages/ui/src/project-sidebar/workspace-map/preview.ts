import type { MapPreviewNode, MapTask, MapTaskStatus } from "./model.js";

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

/** Levels of the mini tree drawn below the folded card; deeper chats still count. */
export const PREVIEW_MAX_DEPTH = 3;
const BRANCH_GAP = 12;

/** A subgroup or project bar inside the mini tree (not a chat, not a `+N`). */
function isBranchBar(node: MapPreviewNode): boolean {
  return node.status === null && !node.key.startsWith("more:");
}

/**
 * Nested mini tree of a folded project or group (T-244, legacy `PratinjauMini` which
 * ran the real `susunTataLetak` on the folded content): branch bars carry their own
 * column of children, chats are thin status bars, and every parent is centred on its
 * children, so a folded group with subgroups reads like the canvas it hides. The
 * tree arrives already trimmed (`branchPreviewTree`); this lays it out and scales it
 * into the 212×70 box. Pure.
 */
export function previewTreeLayout(
  tree: MapPreviewNode,
  options: { maxWidth?: number; maxHeight?: number } = {},
): PreviewLayout {
  const maxWidth = options.maxWidth ?? PREVIEW_MAX_WIDTH;
  const maxHeight = options.maxHeight ?? PREVIEW_MAX_HEIGHT;
  if (tree.children.length === 0 || maxWidth <= 0 || maxHeight <= 0) return EMPTY;

  const heightOf = (node: MapPreviewNode, depth: number) =>
    depth === 0 || isBranchBar(node) ? PROJECT_H : CHAT_H;
  const childrenOf = (node: MapPreviewNode, depth: number) =>
    depth < PREVIEW_MAX_DEPTH ? node.children : [];
  const gap = (a: MapPreviewNode, b: MapPreviewNode) =>
    isBranchBar(a) || isBranchBar(b) ? BRANCH_GAP : CHAT_GAP;

  const spans = new Map<MapPreviewNode, number>();
  const measure = (node: MapPreviewNode, depth: number): number => {
    const kids = childrenOf(node, depth);
    let column = 0;
    kids.forEach((child, index) => {
      column += measure(child, depth + 1);
      if (index > 0) column += gap(kids[index - 1]!, child);
    });
    const span = Math.max(column, heightOf(node, depth));
    spans.set(node, span);
    return span;
  };
  const naturalHeight = measure(tree, 0);

  const bars: PreviewBar[] = [];
  const wires: PreviewWire[] = [];
  let naturalWidth = 0;
  const place = (node: MapPreviewNode, x: number, top: number, depth: number): PreviewBar => {
    const h = heightOf(node, depth);
    const w = depth === 0 ? PROJECT_W : CHAT_W;
    const span = spans.get(node) ?? h;
    const bar: PreviewBar = {
      key: node.key,
      status: node.status,
      x,
      y: top + (span - h) / 2,
      w,
      h,
    };
    bars.push(bar);
    naturalWidth = Math.max(naturalWidth, x + w);
    const kids = childrenOf(node, depth);
    let column = 0;
    kids.forEach((child, index) => {
      column += spans.get(child) ?? 0;
      if (index > 0) column += gap(kids[index - 1]!, child);
    });
    const childX = x + w + COLUMN_GAP;
    let cursor = top + (span - column) / 2;
    const startX = x + w;
    const startY = bar.y + h / 2;
    const half = COLUMN_GAP / 2;
    kids.forEach((child, index) => {
      if (index > 0) cursor += gap(kids[index - 1]!, child);
      const childBar = place(child, childX, cursor, depth + 1);
      const endY = childBar.y + childBar.h / 2;
      wires.push({
        key: `${node.key}>${child.key}`,
        d: `M${startX},${startY} C${startX + half},${startY} ${childX - half},${endY} ${childX},${endY}`,
      });
      cursor += spans.get(child) ?? 0;
    });
    return bar;
  };
  place(tree, 0, 0, 0);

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
