import type { Camera } from "./gesture.js";

/**
 * Interaction rules of the map canvas (T-194, port of the legacy `Kanvas.tsx`).
 *
 * The legacy canvas owned these as small helpers around the pointer handlers:
 * turning a screen click into a world point (`titikDunia`), turning that point into a
 * card offset (`offsetKeTitik`, T-073), deciding what a double click means, and
 * toggling the Ctrl+K palette (T-052). They live here as pure functions so the
 * pointer hook only wires events and the rules stay testable.
 */

/** A point on the canvas, in world (layout) coordinates. */
export interface MapPoint {
  x: number;
  y: number;
}

/** Card box in world coordinates. */
export interface MapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Screen position (relative to the canvas' top-left) → world point (legacy `titikDunia`). */
export function worldPointAt(camera: Camera, px: number, py: number): MapPoint {
  return { x: (px - camera.x) / camera.k, y: (py - camera.y) / camera.k };
}

/**
 * Offset that puts the centre of a card exactly on a world point (legacy
 * `offsetKeTitik`, T-073). Used when a card is born from a double click so it lands
 * where the user clicked instead of at its automatic layout position.
 */
export function offsetToPoint(box: MapBox, point: MapPoint): MapPoint {
  return { x: point.x - (box.x + box.w / 2), y: point.y - (box.y + box.h / 2) };
}

/** Ctrl/⌘+K opens the palette when it is closed and closes it when it is open (T-052). */
export function toggledPaletteOpen(open: boolean): boolean {
  return !open;
}

/** The key that toggles the palette: Ctrl/⌘+K without Alt or Shift. */
export function isPaletteToggle(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === "k"
  );
}

/** What a double click landed on, after the canvas resolves the event target. */
export type MapDoubleClickTarget =
  | "background"
  | "project"
  | "group"
  | "task"
  | "taskTitle"
  | "other";

/** What the double click should do. */
export type MapDoubleClickIntent =
  | "create-chat"
  | "rename-chat"
  | "create-node"
  | "toggle-fold"
  | "none";

/**
 * Double-click rules of the legacy canvas (T-090/T-098/T-073/T-238).
 *
 * - a project card creates a new chat inside it (the fold lives on its chevron);
 * - a group card creates a new chat inside it, like legacy `saatKlikDua` (T-244 B7);
 *   a map-level group cannot hold chats (no project scope), so it folds or opens;
 * - the title of a chat starts the inline rename;
 * - empty canvas creates a free node (a root group) at the pointer, legacy T-073:
 *   the node has no parent and starts with its name editable;
 * - everything else (root, `+N`, a chat body, a control) does nothing, because a
 *   single click already opens a chat and a project has no other double action.
 *
 * Without the shell's create-chat handler a project double click does nothing
 * instead of falling back to folding: the chevron stays the only fold control.
 */
export function doubleClickIntent(
  target: MapDoubleClickTarget,
  canCreateChat: boolean,
  options: { groupScoped?: boolean } = {},
): MapDoubleClickIntent {
  switch (target) {
    case "project":
      return canCreateChat ? "create-chat" : "none";
    case "group":
      return canCreateChat && options.groupScoped ? "create-chat" : "toggle-fold";
    case "taskTitle":
      return "rename-chat";
    case "background":
      return "create-node";
    default:
      return "none";
  }
}
