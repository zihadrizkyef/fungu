import { useEffect, useState } from "react";
import { draftsFromEntries, type StorageEntry } from "./drafts.js";

/**
 * Reactive read of the unsent composer drafts (T-183).
 *
 * There is no event when a draft changes, so the map refreshes when it mounts, when the
 * window regains focus, on cross-window `storage` events, and once a minute while open:
 * that keeps the "draft saved · 5m" label from freezing without touching upstream code.
 */
export function useTaskDrafts(): ReadonlyMap<string, number> {
  const [drafts, setDrafts] = useState<ReadonlyMap<string, number>>(readDrafts);
  useEffect(() => {
    const refresh = () => setDrafts(readDrafts());
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
      window.clearInterval(timer);
    };
  }, []);
  return drafts;
}

function readDrafts(): ReadonlyMap<string, number> {
  try {
    const storage = window.localStorage;
    const entries: StorageEntry[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key === null) continue;
      entries.push({ key, value: storage.getItem(key) });
    }
    return draftsFromEntries(entries);
  } catch {
    // Blocked storage: the map simply shows no draft badges.
    return new Map();
  }
}
