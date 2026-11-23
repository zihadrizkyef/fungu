import type { MapTask } from "./model.js";

/**
 * Pure rules for managing map nodes (T-184): what the card menu offers, what the
 * multi-select bar can do, and the two clipboard texts.
 *
 * Ported from the legacy canvas (`app/src/renderer/kanvas/kelola-node.ts`,
 * `MenuNode.tsx` and `chat/id-chat.ts`) but re-pointed at upstream APIs: the map
 * never owns task facts, so every entry here must have a real handler in
 * `useMapNodeActions`. Entries whose upstream path does not exist yet stay in the
 * menu **disabled with a reason** instead of becoming dead buttons.
 */

/** Legacy `NAMA_MAKS`: a guard, not a product rule. */
export const MAP_NAME_MAX = 200;

/** Trimmed name ready to save, or null when empty or too long (legacy `namaValid`). */
export function validMapName(text: string): string | null {
  const clean = text.trim();
  return clean.length > 0 && clean.length <= MAP_NAME_MAX ? clean : null;
}

export type MapMenuKind = "root" | "node" | "task";

export type MapMenuAction =
  | "enter-project"
  | "new-project"
  | "add-chat"
  | "add-node"
  | "edit-project"
  | "set-folder"
  | "rename"
  | "pin"
  | "move"
  | "reset-position"
  | "copy-id"
  | "copy-for-agent"
  | "archive"
  | "delete"
  | "all-chats";

export interface MapMenuEntry {
  id: MapMenuAction;
  /** Draw a rule above this entry, like the legacy menu sections. */
  separatorBefore?: boolean;
  /** Why the entry cannot run: this shell did not hand the map the handler. */
  disabled?: "unavailable";
}

export interface MapMenuOptions {
  /** The placeholder branch that collects chats without a project. */
  unassigned?: boolean;
  /** True when the shell gave the map a create-chat handler (T-181 plumbing). */
  canCreateChat?: boolean;
  /** True when the shell gave the map a project service (node create/move/folder). */
  canManageNode?: boolean;
  /** Current pinned state of the node, so one "pin" entry can toggle. */
  pinned?: boolean;
  /** True when the card carries a manual offset; resetting otherwise does nothing. */
  canReset?: boolean;
  /** False when the map does not offer the "enter project" view (T-185). */
  canEnterProject?: boolean;
  /** True when the node owns a folder itself, so the upstream editor can edit it. */
  hasOwnFolder?: boolean;
}

/**
 * Menu of one card.
 *
 * A node is a folder, not a chat: it can hold new chats and new subnodes, be
 * renamed, starred, given a folder, moved under another node and deleted with its
 * whole subtree (K-97, T-268). The placeholder branch ("Tanpa proyek") has no
 * upstream project, so it only offers chats. A chat keeps the legacy set and moves
 * between nodes through `moveTask`.
 */
export function mapMenuEntries(kind: MapMenuKind, options: MapMenuOptions = {}): MapMenuEntry[] {
  const createChat: MapMenuEntry = {
    id: "add-chat",
    ...(options.canCreateChat ? {} : { disabled: "unavailable" as const }),
  };
  const reset: MapMenuEntry = {
    id: "reset-position",
    ...(options.canReset ? {} : { disabled: "unavailable" as const }),
  };
  const enter: MapMenuEntry = {
    id: "enter-project",
    ...(options.canEnterProject === false ? { disabled: "unavailable" as const } : {}),
  };
  const manageable: { disabled?: "unavailable" } =
    options.canManageNode === false ? { disabled: "unavailable" as const } : {};

  if (kind === "root") {
    // Canvas menu (right click on the background, T-257): a project or a free node
    // at the pointer (K-91); both land through the upstream service.
    return [{ id: "new-project" }, { id: "add-node" }];
  }

  if (kind === "task") {
    return [
      { id: "rename" },
      { id: "pin" },
      { id: "move" },
      reset,
      { id: "copy-id", separatorBefore: true },
      { id: "copy-for-agent" },
      { id: "archive", separatorBefore: true },
      { id: "delete" },
    ];
  }

  if (options.unassigned) {
    return [createChat, { id: "all-chats", separatorBefore: true }];
  }

  return [
    // "Enter project" (T-185) is the map's own view switch, so it never depends on
    // an upstream service: it turns the branch into the root of the canvas.
    enter,
    createChat,
    { id: "add-node", ...manageable },
    { id: "rename", separatorBefore: true },
    { id: "set-folder", ...manageable },
    // The upstream editor is only meaningful when the node has its own root folder;
    // "Atur folder…" is the way to give it one (T-268).
    ...(options.hasOwnFolder ? [{ id: "edit-project" as const, ...manageable }] : []),
    { id: "pin" },
    { id: "move", ...manageable },
    reset,
    { id: "all-chats", separatorBefore: true },
    // Deleting a node takes its subnodes and their chats along (K-97 model 10).
    { id: "delete", separatorBefore: true },
  ];
}

/** Actions of the multi-select bar: plus "fold" for selected nodes (T-194, T-244). */
export type MapSelectionAction = "pin" | "move" | "archive" | "delete" | "fold" | "clear";

/** Multi-select bar of the legacy canvas (T-090), minus the legacy-only entries. */
export const MAP_SELECTION_ACTIONS: readonly MapSelectionAction[] = [
  "pin",
  "move",
  "archive",
  "delete",
  "fold",
  "clear",
];

/**
 * One "pin" button for many cards: pin all unless every one is already pinned, so
 * a second press undoes the first (legacy `semuaBerbintang` behaviour).
 */
export function selectionPinState(pinnedStates: readonly boolean[]): "pin" | "unpin" {
  return pinnedStates.length > 0 && pinnedStates.every(Boolean) ? "unpin" : "pin";
}

/** Tasks that exist in the current tree; stale keys from a refreshed tree are dropped. */
export function liveSelection(
  keys: ReadonlySet<string>,
  known: ReadonlyMap<string, { task?: unknown }>,
): string[] {
  const ids: string[] = [];
  for (const key of keys) {
    const node = known.get(key);
    if (node?.task) ids.push(key);
  }
  return ids;
}

/** Plain task id — what upstream APIs take, and what legacy copied as `#42`. */
export function taskIdText(task: Pick<MapTask, "id">): string {
  return task.id;
}

/**
 * Sentence an agent in another session can use to find this chat. The legacy text
 * pointed at `scripts/bedah-chat.js`, which only reads the legacy database, so the
 * fork version carries the task id and the folder instead.
 */
export function taskForAgentText(task: Pick<MapTask, "id" | "title" | "workspacePath">): string {
  const title = task.title.replace(/\s+/g, " ").trim() || "tanpa nama";
  return `Chat Fungu “${title}” · task ${task.id} · folder ${task.workspacePath}`;
}

/** Card kinds the multi-select "Lipat" folds (project cards, like legacy `KotakPilih`). */
export function selectionCanFold(kinds: readonly string[]): boolean {
  return kinds.some((kind) => kind === "project");
}
