/**
 * Stores an engine's own session id (e.g. the opencode `ses_...` id) as a generic session-store
 * entry, so no upstream table or column changes. A missing entry means a fresh engine session.
 */
import type { SessionId, SessionStorePort } from "@zcode/contracts";

export async function readEngineSessionEntry<T extends { [key: string]: unknown }>(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  entryType: string,
  isValid: (data: unknown) => data is T,
): Promise<T | null> {
  if (!store?.sessionEntries) return null;
  try {
    const entries = await store.sessionEntries({ sessionID: sessionId, type: entryType });
    const data = entries.at(-1)?.data;
    return isValid(data) ? data : null;
  } catch {
    return null;
  }
}

export async function writeEngineSessionEntry(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  entryType: string,
  data: Record<string, unknown>,
): Promise<void> {
  if (!store?.saveSessionEntry) return;
  const now = Date.now();
  await store.saveSessionEntry({
    id: `${entryType}:${sessionId}`,
    sessionID: sessionId,
    type: entryType,
    touchSession: false,
    time: { created: now, updated: now },
    data,
  });
}
