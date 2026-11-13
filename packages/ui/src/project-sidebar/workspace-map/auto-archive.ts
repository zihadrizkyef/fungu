import type { MapTaskStatus } from "./model.js";

/**
 * Automatic archiving of finished chats (T-196, decision 2026-11-14).
 *
 * The legacy app archived every chat whose session had been `beres` for
 * `HARI_ARSIP_OTOMATIS` days (`app/src/main/db/node-repo.ts` → `arsipkanBeresLama`),
 * checked once at startup and then hourly. The fork keeps the same rule with the user's
 * threshold of **one day**, and adds one guard the legacy query did not have: a chat that
 * the user pinned to "Fokus hari ini" is never archived automatically.
 *
 * Everything here is pure so the rule can be tested without a window.
 */

/** The user's threshold (2026-11-14): finished chats older than one day. */
export const AUTO_ARCHIVE_DAYS = 1;

/** How often the map re-checks while it is open (legacy `JEDA_ARSIP_OTOMATIS_MS`). */
export const AUTO_ARCHIVE_INTERVAL_MS = 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** One chat the rule looks at; the fields the decision needs. */
export interface AutoArchiveCandidate {
  /** Card key (`task:<id>`), what `archiveTasks()` takes. */
  key: string;
  status: MapTaskStatus;
  archived: boolean;
  pinned: boolean;
  /** Latest activity of the chat; `0` when upstream has no timestamp yet. */
  lastActivityAt: number;
}

/**
 * Card keys of the chats that are old enough to archive.
 *
 * A chat is archived when it is `done`, not already archived, not pinned, and its last
 * activity is older than `days` days.
 */
export function staleDoneKeys(
  candidates: readonly AutoArchiveCandidate[],
  now: number,
  days: number = AUTO_ARCHIVE_DAYS,
): string[] {
  const cutoff = now - days * DAY_MS;
  const keys: string[] = [];
  for (const candidate of candidates) {
    if (candidate.status !== "done") continue;
    if (candidate.archived || candidate.pinned) continue;
    // Without a timestamp the age is unknown, so leave the chat alone.
    if (!candidate.lastActivityAt || candidate.lastActivityAt >= cutoff) continue;
    keys.push(candidate.key);
  }
  return keys;
}
