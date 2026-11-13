/**
 * "Leave this chat alone" list for the automatic archive (T-196).
 *
 * Upstream has no status mutation, so the fork cannot do what the legacy app did when a
 * chat was pulled out of the archive (it set the session back to `nunggu` so the next
 * sweep would not re-archive it). Instead the keys the user restored by hand — or brought
 * back through "Urungkan" — are remembered here, and the sweep skips them.
 *
 * The store is per app install (localStorage), so a restore survives a restart. Entries
 * are capped: the oldest are dropped first, which is safe because the sweep only ever
 * *skips* chats.
 */

export const AUTO_ARCHIVE_SKIP_KEY = "fungu:project-map:no-auto-archive";

/** Enough for months of manual restores without letting the list grow forever. */
export const AUTO_ARCHIVE_SKIP_LIMIT = 200;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function storage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Keys the sweep must skip. A broken or foreign value simply means "nothing skipped". */
export function readAutoArchiveSkip(store: StorageLike | null = storage()): Set<string> {
  if (!store) return new Set();
  try {
    const raw = store.getItem(AUTO_ARCHIVE_SKIP_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return new Set();
  }
}

/**
 * Remember `keys` so the sweep leaves them alone, then return the new set.
 *
 * `existing` is the set the caller already read, so a batch restore does not lose the
 * entries written by an earlier one.
 */
export function rememberAutoArchiveSkip(
  keys: readonly string[],
  existing: ReadonlySet<string>,
  store: StorageLike | null = storage(),
): Set<string> {
  const next = new Set(existing);
  for (const key of keys) next.add(key);
  const capped = [...next].slice(-AUTO_ARCHIVE_SKIP_LIMIT);
  const result = new Set(capped);
  if (store) {
    try {
      store.setItem(AUTO_ARCHIVE_SKIP_KEY, JSON.stringify(capped));
    } catch {
      // A full or blocked storage must not break the restore itself.
    }
  }
  return result;
}
