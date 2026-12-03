/**
 * Stores an engine's own session id (e.g. the opencode `ses_...` id) as a generic session-store
 * entry, so no upstream table or column changes. A missing entry means a fresh engine session.
 */
import { SESSION_ENTRY_MODEL_SELECTION } from "@zcode/contracts";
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

/**
 * Bug 根因: giliran mesin luar melewati runtime ZCode, jadi entry `runtime/model_selection` sesi
 * (satu-satunya sumber pilihan model saat sesi dibuka ulang dingin, lihat
 * `restorePersistedModelSelection`) tetap berisi model default saat sesi dibuat. Setelah restart,
 * chat terbuka dengan model itu. Perbaikan: tiap giliran menulis pilihannya ke entry yang sama
 * (id stabil, upsert). Registry ZCode tidak mengenal provider mesin luar, jadi restore hanya
 * menyimpannya sebagai niat (`restoredModelSelection`) dan tidak mengikatnya ke runtime.
 */
export async function writeEngineModelSelection(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  providerId: string,
  selection: { modelId: string; effort?: string | null },
): Promise<void> {
  if (!store?.saveSessionEntry) return;
  const now = Date.now();
  await store.saveSessionEntry({
    id: `${sessionId}:runtime-model-selection`,
    sessionID: sessionId,
    type: SESSION_ENTRY_MODEL_SELECTION,
    touchSession: false,
    time: { created: now, updated: now },
    data: {
      providerId,
      modelId: selection.modelId,
      ...(selection.effort ? { options: { reasoningLevel: selection.effort } } : {}),
    },
  });
}
