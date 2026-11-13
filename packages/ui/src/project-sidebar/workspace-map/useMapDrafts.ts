import { useEffect, useState } from "react";
import { readV4ComposerDraftIndex } from "@/v4/composer/composerDraftStore.js";

/**
 * Saved composer drafts per chat, for the map cards (T-183, legacy T-161).
 *
 * The drafts live in the v4 composer store under the workspace key, scoped by
 * `taskId`. There is no "list all drafts" API upstream, so the map reads the same
 * storage the composer writes (one small export on the store) and refreshes when
 * another window changes it, when the window regains focus and once a minute so a
 * relative "5 mnt lalu" label does not freeze. Storage failures degrade to "no
 * drafts" instead of breaking the map.
 */

function readIndex(workspacePath: string, workspaceIdentity?: string): ReadonlyMap<string, number> {
  try {
    return readV4ComposerDraftIndex(workspacePath, workspaceIdentity);
  } catch {
    return new Map<string, number>();
  }
}

export function useMapDrafts(
  workspacePath: string,
  workspaceIdentity?: string,
): ReadonlyMap<string, number> {
  const [drafts, setDrafts] = useState<ReadonlyMap<string, number>>(() =>
    readIndex(workspacePath, workspaceIdentity),
  );

  useEffect(() => {
    const refresh = (): void => setDrafts(readIndex(workspacePath, workspaceIdentity));
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [workspacePath, workspaceIdentity]);

  return drafts;
}
