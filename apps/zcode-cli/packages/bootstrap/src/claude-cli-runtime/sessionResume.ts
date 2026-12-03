/**
 * Stores the Claude `session_id` for `--resume` as a generic session-store entry, so no
 * upstream table or column changes. A missing entry means a fresh Claude chat.
 */
import { CLAUDE_CLI_PROVIDER_ID, CLAUDE_SESSION_ENTRY_TYPE } from "@zcode/shared/claude-cli";
import type { SessionId, SessionStorePort } from "@zcode/contracts";
import {
  readEngineSessionEntry,
  writeEngineModelSelection,
  writeEngineSessionEntry,
} from "../external-engine/index.js";

export interface StoredClaudeSession {
  claudeSessionId: string;
  model?: string | null;
  effort?: string | null;
  [key: string]: unknown;
}

const isStored = (data: unknown): data is StoredClaudeSession =>
  typeof data === "object" &&
  data !== null &&
  typeof (data as StoredClaudeSession).claudeSessionId === "string";

export function readStoredClaudeSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
): Promise<StoredClaudeSession | null> {
  return readEngineSessionEntry(store, sessionId, CLAUDE_SESSION_ENTRY_TYPE, isStored);
}

/**
 * Bug 根因：giliran Claude melewati runtime ZCode, jadi entry `runtime/model_selection` sesi
 * (satu-satunya sumber pilihan model saat sesi dibuka ulang dingin, lihat
 * `restorePersistedModelSelection`) tetap berisi model default saat sesi dibuat (mis. DeepSeek).
 * Setelah aplikasi/laptop restart, chat Claude terbuka dengan model itu.
 * Perbaikan: tiap giliran Claude menulis pilihan Claude ke entry yang sama (id stabil, upsert).
 * Logika upsert ada di `writeEngineModelSelection`.
 */
export function writeClaudeModelSelection(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  selection: { modelId: string; effort?: string | null },
): Promise<void> {
  return writeEngineModelSelection(store, sessionId, CLAUDE_CLI_PROVIDER_ID, selection);
}

export function writeStoredClaudeSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  data: StoredClaudeSession,
): Promise<void> {
  return writeEngineSessionEntry(store, sessionId, CLAUDE_SESSION_ENTRY_TYPE, data);
}
