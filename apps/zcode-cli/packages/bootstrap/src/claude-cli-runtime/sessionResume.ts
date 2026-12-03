/**
 * Stores the Claude `session_id` for `--resume` as a generic session-store entry, so no
 * upstream table or column changes. A missing entry means a fresh Claude chat.
 */
import { CLAUDE_CLI_PROVIDER_ID, CLAUDE_SESSION_ENTRY_TYPE } from "@zcode/shared/claude-cli";
import { SESSION_ENTRY_MODEL_SELECTION } from "@zcode/contracts";
import type { SessionId, SessionStorePort } from "@zcode/contracts";

export interface StoredClaudeSession {
  claudeSessionId: string;
  model?: string | null;
  effort?: string | null;
}

export async function readStoredClaudeSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
): Promise<StoredClaudeSession | null> {
  if (!store?.sessionEntries) return null;
  try {
    const entries = await store.sessionEntries({
      sessionID: sessionId,
      type: CLAUDE_SESSION_ENTRY_TYPE,
    });
    const data = entries.at(-1)?.data as StoredClaudeSession | undefined;
    return data && typeof data.claudeSessionId === "string" ? data : null;
  } catch {
    return null;
  }
}

/**
 * Bug 根因：giliran Claude melewati runtime ZCode, jadi entry `runtime/model_selection` sesi
 * (satu-satunya sumber pilihan model saat sesi dibuka ulang dingin, lihat
 * `restorePersistedModelSelection`) tetap berisi model default saat sesi dibuat (mis. DeepSeek).
 * Setelah aplikasi/laptop restart, chat Claude terbuka dengan model itu.
 * Perbaikan: tiap giliran Claude menulis pilihan Claude ke entry yang sama (id stabil, upsert).
 * Registry ZCode tidak mengenal `claude-cli`, jadi resume hanya menyimpannya sebagai niat
 * (`restoredModelSelection`) dan tidak mengikatnya ke runtime — itu memang yang diinginkan.
 */
export async function writeClaudeModelSelection(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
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
      providerId: CLAUDE_CLI_PROVIDER_ID,
      modelId: selection.modelId,
      ...(selection.effort ? { options: { reasoningLevel: selection.effort } } : {}),
    },
  });
}

export async function writeStoredClaudeSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  data: StoredClaudeSession,
): Promise<void> {
  if (!store?.saveSessionEntry) return;
  const now = Date.now();
  await store.saveSessionEntry({
    id: `${CLAUDE_SESSION_ENTRY_TYPE}:${sessionId}`,
    sessionID: sessionId,
    type: CLAUDE_SESSION_ENTRY_TYPE,
    touchSession: false,
    time: { created: now, updated: now },
    data,
  });
}
