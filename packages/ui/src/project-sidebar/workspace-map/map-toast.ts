import type { MapBranch } from "./map-forest.js";
import { isPlaceholderTitle } from "./cards.js";
import { archiveChatKeys } from "./map-keyboard.js";

/**
 * Archive toast wording (T-246 B11), after the legacy `arsipkanNode`: the toast names
 * what went away instead of only counting it.
 *
 * - one chat: “Judul chat” diarsipkan
 * - one project or group card: N chat di “Nama” diarsipkan (the card itself stays,
 *   so the toast says its chats went, not the card)
 * - anything else: N chat diarsipkan; the automatic archive keeps its own line.
 *
 * Pure: the hook turns the result into a locale message.
 */

/** Longest chat title quoted in the toast before it is cut with an ellipsis. */
export const TOAST_TITLE_MAX = 40;

export type ArchiveToastMessage =
  | { id: "toast.autoArchived"; values: { count: number } }
  | { id: "toast.archivedOne"; values: { name: string } }
  | { id: "toast.archivedBranch"; values: { count: number; name: string } }
  | { id: "toast.archived"; values: { count: number } };

/** The card a single-card archive came from; absent for multi-select and chats. */
export interface ArchiveBranch {
  name: string;
  unassigned: boolean;
}

/** Chat keys an archive of `keys` covers, plus the branch when it was one card. */
export interface ArchiveScope {
  keys: string[];
  branch?: ArchiveBranch;
}

/**
 * Expand card keys to the chats they archive (`archiveChatKeys`, T-242 R4) and remember
 * the card when exactly one project or group was archived, so the toast can name it.
 */
export function archiveScope(
  keys: readonly string[],
  byKey: ReadonlyMap<string, MapBranch>,
): ArchiveScope {
  const chats = archiveChatKeys(keys, byKey);
  const only = keys.length === 1 ? byKey.get(keys[0]!) : undefined;
  if (!only) return { keys: chats };
  const card = only.card;
  const branch =
    card.kind === "project"
      ? { name: card.project.name, unassigned: Boolean(card.project.unassigned) }
      : { name: card.group.name, unassigned: false };
  return { keys: chats, branch };
}

/** Cut a long title so the toast stays one comfortable line. */
export function toastTitle(title: string): string {
  const clean = title.trim().replace(/\s+/g, " ");
  return clean.length > TOAST_TITLE_MAX
    ? `${clean.slice(0, TOAST_TITLE_MAX - 1).trimEnd()}…`
    : clean;
}

export function archiveToastMessage(input: {
  count: number;
  auto?: boolean | undefined;
  /** Title of the only chat archived; placeholder titles read as `labels.untitled`. */
  chatTitle?: string | undefined;
  /** The only project/group card archived; "Tanpa proyek" reads as `labels.unassigned`. */
  branch?: ArchiveBranch | undefined;
  labels: { unassigned: string; untitled: string };
}): ArchiveToastMessage {
  const { count, branch, labels } = input;
  if (input.auto) return { id: "toast.autoArchived", values: { count } };
  if (branch) {
    const name = branch.unassigned ? labels.unassigned : toastTitle(branch.name);
    return { id: "toast.archivedBranch", values: { count, name } };
  }
  if (count === 1 && input.chatTitle !== undefined) {
    const title = isPlaceholderTitle(input.chatTitle) ? labels.untitled : input.chatTitle;
    return { id: "toast.archivedOne", values: { name: toastTitle(title) } };
  }
  return { id: "toast.archived", values: { count } };
}
