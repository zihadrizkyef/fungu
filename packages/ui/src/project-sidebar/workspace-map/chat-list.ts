import type { MapChatRow, MapTaskStatus } from "./model.js";

/**
 * Pure rules for the "Semua chat di proyek" panel (T-184).
 *
 * Ported from the legacy panel (`app/src/renderer/kanvas/daftar-chat.ts` and
 * `PanelDaftarChat.tsx`), with one difference: the legacy panel asked SQLite for a
 * page at a time, while the map already holds the whole tree. So paging here is
 * purely client-side — same tabs, same search, same "muat N lagi", no new upstream
 * query and no extra IPC.
 */

export type MapChatTab = "active" | "done" | "archived";

export const MAP_CHAT_TABS: readonly MapChatTab[] = ["active", "done", "archived"];

/** Rows per page ("Muat 30 lagi"), same as the legacy `CHAT_PER_HALAMAN`. */
export const MAP_CHAT_PAGE = 30;

/** Typing is debounced before the list is recomputed (legacy `JEDA_SARING_MS`). */
export const MAP_CHAT_SEARCH_DEBOUNCE_MS = 250;

/** A finished chat sits in `done` until the user archives it. */
export function chatTabOf(row: Pick<MapChatRow, "archived" | "status">): MapChatTab {
  if (row.archived) return "archived";
  return row.status === "done" ? "done" : "active";
}

/** Counts on the three tab buttons; the archived tab counts what the canvas hides. */
export function countChatTabs(
  rows: readonly Pick<MapChatRow, "archived" | "status">[],
): Record<MapChatTab, number> {
  const counts: Record<MapChatTab, number> = { active: 0, done: 0, archived: 0 };
  for (const row of rows) counts[chatTabOf(row)]++;
  return counts;
}

/** Case-insensitive title match (legacy "Saring di grup ini…"). */
export function matchesChatQuery(row: Pick<MapChatRow, "title">, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return !needle || row.title.toLowerCase().includes(needle);
}

/**
 * Rows of one tab, newest activity first.
 *
 * Tabs are exclusive: a chat that finished is not listed again under "Aktif", which
 * matches the legacy counts and keeps the tab numbers adding up to the project total.
 */
export function chatsInTab<
  T extends Pick<MapChatRow, "archived" | "status" | "title" | "updatedAt">,
>(rows: readonly T[], tab: MapChatTab, query = ""): T[] {
  return rows
    .filter((row) => chatTabOf(row) === tab && matchesChatQuery(row, query))
    .sort((left, right) => right.updatedAt - left.updatedAt);
}

/** First `count` rows; the panel grows the count by one page per click. */
export function pageChats<T>(rows: readonly T[], count: number): T[] {
  return rows.slice(0, Math.max(0, count));
}

/** Rows still behind the current page, for the "Muat 30 lagi · sisa N" button. */
export function remainingChats(total: number, loaded: number): number {
  return Math.max(0, total - loaded);
}

/**
 * Append a page without duplicating rows. Kept for parity with the legacy panel and
 * for the restore path: after unarchiving, the tree refresh may briefly return the
 * same row in two pages.
 */
export function mergeChatPage<T extends Pick<MapChatRow, "id">>(
  existing: readonly T[],
  page: readonly T[],
): T[] {
  const seen = new Set(existing.map((row) => row.id));
  return [...existing, ...page.filter((row) => !seen.has(row.id))];
}

/** Drop one row after it was restored from the archive (legacy `tanpaBaris`). */
export function withoutChat<T extends Pick<MapChatRow, "id">>(rows: readonly T[], id: string): T[] {
  return rows.filter((row) => row.id !== id);
}

/** Strip the archived tab entry count after a restore, never below zero. */
export function decrementArchived(
  counts: Record<MapChatTab, number>,
  tab: MapChatTab,
): Record<MapChatTab, number> {
  return { ...counts, [tab]: Math.max(0, counts[tab] - 1) };
}

/** Statuses worth a pill in a panel row; the quiet ones keep only their dot. */
export const MAP_CHAT_ROW_PILLED: readonly MapTaskStatus[] = [
  "attention",
  "failed",
  "running",
  "waiting",
  "draft",
];
