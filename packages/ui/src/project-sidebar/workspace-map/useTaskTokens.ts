import { useEffect, useMemo, useState } from "react";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import type { MapTask } from "./model.js";

/**
 * Token usage chips on the chat cards (T-183).
 *
 * Upstream exposes one call per task (`getTaskTokenUsage`) and there is no
 * historical cost, so this is deliberately lazy: only chats that are actually
 * drawn on the map are asked for, at most four at a time, and the answer is cached
 * per task until the upstream task is touched again (`updatedAt` changes). A fold
 * that hides a project costs zero calls, and a failing call is remembered as "no
 * chip" instead of throwing into render or toasting at the user.
 */

interface TokenEntry {
  updatedAt: number;
  /** null = asked and unavailable; keeps the map from retrying every render. */
  tokens: number | null;
}

const CACHE = new Map<string, TokenEntry>();
const MAX_CONCURRENT = 4;

/** Exposed for tests: forget every cached answer. */
export function clearTaskTokenCache(): void {
  CACHE.clear();
}

export function useTaskTokens(tasks: readonly MapTask[]): ReadonlyMap<string, number> {
  const services = useBaseWorkspaceServices();
  const service = services.zcodeTaskService;
  const [version, setVersion] = useState(0);

  // Only tasks whose cached answer is stale need a call.
  const pending = useMemo(() => {
    void version;
    const list: MapTask[] = [];
    for (const task of tasks) {
      if (CACHE.get(task.id)?.updatedAt === task.updatedAt) continue;
      list.push(task);
    }
    return list;
  }, [tasks, version]);

  useEffect(() => {
    if (!pending.length) return;
    let cancelled = false;
    const queue = pending.slice();

    const worker = async (): Promise<void> => {
      for (let task = queue.shift(); task && !cancelled; task = queue.shift()) {
        let tokens: number | null = null;
        try {
          const result = await service.getTaskTokenUsage({
            taskId: task.id,
            workspacePath: task.workspacePath,
            workspaceIdentity: task.workspaceIdentity,
          });
          tokens = Number.isFinite(result.totalTokens) ? result.totalTokens : null;
        } catch {
          // Unavailable (no usage row, host offline, protocol drift): no chip, no toast.
          tokens = null;
        }
        if (cancelled) return;
        CACHE.set(task.id, { updatedAt: task.updatedAt, tokens });
        setVersion((current) => current + 1);
      }
    };

    const workers = Array.from({ length: Math.min(MAX_CONCURRENT, queue.length) }, () =>
      worker().catch(() => undefined),
    );
    void Promise.all(workers);
    return () => {
      cancelled = true;
    };
  }, [pending, service]);

  return useMemo(() => {
    void version;
    const tokens = new Map<string, number>();
    for (const task of tasks) {
      const cached = CACHE.get(task.id);
      if (cached?.tokens != null) tokens.set(task.id, cached.tokens);
    }
    return tokens;
  }, [tasks, version]);
}
