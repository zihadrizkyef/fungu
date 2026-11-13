import { useEffect, useRef, useState } from "react";
import { AUTO_ARCHIVE_INTERVAL_MS, staleDoneKeys } from "./auto-archive.js";
import type { AutoArchiveCandidate } from "./auto-archive.js";
import { readAutoArchiveSkip, rememberAutoArchiveSkip } from "./auto-archive-skip.js";

/**
 * Runs the automatic archive once the project tree is loaded, then hourly while the map
 * stays open (T-196). The threshold and the decision live in `auto-archive.ts`; this hook
 * only decides *when* to ask, and which chats the user has already pulled out of the
 * archive by hand (`auto-archive-skip.ts`).
 *
 * The check is idempotent: archiving changes the tree, which flips `ready` off and on
 * again, so the sweep runs once more. By then the archived chats carry `archived: true`,
 * and `requested` keeps the keys that are already on their way out, so nothing is
 * archived or announced twice.
 */
export function useMapAutoArchive({
  candidates,
  ready,
  archive,
}: {
  candidates: readonly AutoArchiveCandidate[];
  /** True once the project tree has loaded; before that the list is empty. */
  ready: boolean;
  /** Archive the given cards and offer the undo (the map's own action). */
  archive(keys: string[], options: { auto: true }): void;
}): {
  /** Mark chats as "never archive automatically", e.g. after the user restored them. */
  skip(keys: readonly string[]): void;
} {
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(() => readAutoArchiveSkip());
  const latest = useRef({ candidates, archive, skipped });
  latest.current = { candidates, archive, skipped };
  /** Cards already handed to `archive()` in this mount, so a refresh cannot repeat them. */
  const requested = useRef(new Set<string>());

  useEffect(() => {
    if (!ready) return;
    const run = (): void => {
      const { candidates: current, archive: send, skipped: ignore } = latest.current;
      const keys = staleDoneKeys(current, Date.now()).filter(
        (key) => !ignore.has(key) && !requested.current.has(key),
      );
      if (!keys.length) return;
      for (const key of keys) requested.current.add(key);
      send(keys, { auto: true });
    };
    run();
    const timer = setInterval(run, AUTO_ARCHIVE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [ready]);

  return {
    skip: (keys) => {
      if (!keys.length) return;
      const next = rememberAutoArchiveSkip(keys, latest.current.skipped);
      // Keep the ref in sync for the interval that is already scheduled.
      latest.current.skipped = next;
      setSkipped(next);
    },
  };
}
