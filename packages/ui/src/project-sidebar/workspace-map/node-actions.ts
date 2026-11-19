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

export type MapMenuKind = "root" | "project" | "task" | "group";

export type MapMenuAction =
  | "enter-project"
  | "new-project"
  | "add-chat"
  | "add-group"
  | "edit-project"
  | "set-folder"
  | "rename"
  | "pin"
  | "move"
  | "move-project"
  | "reset-position"
  | "copy-id"
  | "copy-for-agent"
  | "archive"
  | "delete"
  | "all-chats";

export interface MapMenuEntry {
  id: MapMenuAction;
  /** Draw a rule above this entry, like the legacy menu groups. */
  separatorBefore?: boolean;
  /** Why the entry cannot run: this shell did not hand the map the handler. */
  disabled?: "unavailable";
}

export interface MapMenuOptions {
  /** The placeholder branch that collects chats without a project. */
  unassigned?: boolean;
  /** True when the shell gave the map a create-chat handler (T-181 plumbing). */
  canCreateChat?: boolean;
  /** Current pinned state of the node, so one "pin" entry can toggle. */
  pinned?: boolean;
  /** True when the card carries a manual offset; resetting otherwise does nothing. */
  canReset?: boolean;
  /** False when the map does not offer the "enter project" view (T-185). */
  canEnterProject?: boolean;
  /** Group only (T-174): the group is scoped, so chats can be created inside. */
  groupScoped?: boolean;
}

/**
 * Menu of one card.
 *
 * A project is a folder, not a chat: it can hold new chats, be renamed/pinned
 * through the upstream editor, and open its chat list. Its "delete" removes the
 * project record *and* the chats inside it, like the legacy group node (T-260);
 * the confirmation offers "Arsipkan saja" first. A chat gets the full legacy set.
 * A synthetic group (T-174) is Fungu display data, so its rename, folder and star
 * are the map's own; "archive" archives every chat in its branch (no schema change,
 * T-244) and its delete only dissolves the container.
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

  if (kind === "root") {
    // Canvas menu (right click on the background, T-257): the new-project entry that
    // used to sit on the synthetic root card, plus a node under the pointer.
    return [{ id: "new-project" }, { id: "add-group" }];
  }

  if (kind === "group") {
    // Legacy `MenuNode` order for a group (T-244 B8): create, then edit, star,
    // position, the chat list, and archive (its chats) before dissolving it.
    return [
      enter,
      ...(options.groupScoped ? [createChat] : []),
      { id: "add-group" },
      { id: "rename", separatorBefore: true },
      { id: "set-folder" },
      { id: "move" },
      { id: "pin" },
      reset,
      { id: "all-chats", separatorBefore: true },
      { id: "archive", separatorBefore: true },
      { id: "delete" },
    ];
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
    return [createChat, { id: "add-group" }, { id: "all-chats", separatorBefore: true }];
  }

  return [
    // "Enter project" (T-185) is the map's own view switch, so it never depends on
    // an upstream service: it turns the branch into the root of the canvas.
    enter,
    createChat,
    // Subgroups organise the chats of this project (T-174).
    { id: "add-group" },
    { id: "edit-project", separatorBefore: true },
    { id: "pin" },
    { id: "move" },
    reset,
    { id: "all-chats", separatorBefore: true },
    // Deleting a project takes its chats with it, like the legacy group node (T-260).
    { id: "delete", separatorBefore: true },
  ];
}

/** Actions of the multi-select bar: plus "fold" for selected projects and groups (T-194, T-244). */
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

/** Card kinds the multi-select "Lipat" folds (T-244 R7: groups too, like legacy `KotakPilih`). */
export function selectionCanFold(kinds: readonly string[]): boolean {
  return kinds.some((kind) => kind === "project" || kind === "group");
}
