/**
 * Stores the opencode session id (`ses_...`) for `session/load` as a generic session-store
 * entry (`fungu:opencode-session-id`). A missing entry means a fresh opencode session.
 */
import { OPENCODE_PROVIDER_ID, OPENCODE_SESSION_ENTRY_TYPE } from "@zcode/shared/opencode";
import {
  SESSION_ENTRY_MODEL_SELECTION,
  type SessionId,
  type SessionStorePort,
} from "@zcode/contracts";
import { readEngineSessionEntry, writeEngineSessionEntry } from "../external-engine/index.js";

export interface StoredOpencodeSession {
  opencodeSessionId: string;
  model?: string | null;
  [key: string]: unknown;
}

const isStored = (data: unknown): data is StoredOpencodeSession =>
  typeof data === "object" &&
  data !== null &&
  typeof (data as StoredOpencodeSession).opencodeSessionId === "string";

export function readStoredOpencodeSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
): Promise<StoredOpencodeSession | null> {
  return readEngineSessionEntry(store, sessionId, OPENCODE_SESSION_ENTRY_TYPE, isStored);
}

export function writeStoredOpencodeSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  data: StoredOpencodeSession,
): Promise<void> {
  return writeEngineSessionEntry(store, sessionId, OPENCODE_SESSION_ENTRY_TYPE, data);
}

/**
 * Bug 根因: giliran opencode melewati runtime ZCode, jadi entry `runtime/model_selection` sesi
 * (satu-satunya sumber pilihan model saat sesi dibuka ulang dingin, lihat
 * `restorePersistedModelSelection`) tetap berisi model default saat sesi dibuat (mis. DeepSeek).
 * Setelah aplikasi/laptop restart, chat opencode terbuka dengan model itu, bukan model gratis
 * opencode yang terakhir dipakai. Perbaikan: tiap giliran opencode menulis pilihannya ke entry
 * yang sama (id stabil, upsert), sama seperti jalur Claude (`writeClaudeModelSelection`).
 * Registry ZCode tidak mengenal `opencode-acp`, jadi restore hanya menyimpannya sebagai niat
 * (`restoredModelSelection`) dan tidak mengikatnya ke runtime — itu memang yang diinginkan.
 */
export async function writeOpencodeModelSelection(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  modelId: string,
): Promise<void> {
  if (!store?.saveSessionEntry) return;
  const now = Date.now();
  await store.saveSessionEntry({
    id: `${sessionId}:runtime-model-selection`,
    sessionID: sessionId,
    type: SESSION_ENTRY_MODEL_SELECTION,
    touchSession: false,
    time: { created: now, updated: now },
    data: { providerId: OPENCODE_PROVIDER_ID, modelId },
  });
}
