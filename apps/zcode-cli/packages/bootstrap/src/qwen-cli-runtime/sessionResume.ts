/**
 * Menyimpan id sesi engine Qwen untuk `session/load` sebagai entri session-store generik
 * (`fungu:qwen-cli-session-id`, tanpa perubahan schema). Tidak ada entri = sesi Qwen baru.
 * Riwayat Qwen sendiri hidup di `~/.qwen/projects/<project_id>/chats/<sessionId>.jsonl` (Q0);
 * Fungu hanya menyimpan id-nya.
 */
import { QWEN_CLI_SESSION_ENTRY_TYPE } from "@zcode/shared/qwen-cli";
import type { SessionId, SessionStorePort } from "@zcode/contracts";
import { readEngineSessionEntry, writeEngineSessionEntry } from "../external-engine/index.js";

export interface StoredQwenSession {
  qwenSessionId: string;
  model?: string | null;
  [key: string]: unknown;
}

const isStored = (data: unknown): data is StoredQwenSession =>
  typeof data === "object" &&
  data !== null &&
  typeof (data as StoredQwenSession).qwenSessionId === "string";

export function readStoredQwenSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
): Promise<StoredQwenSession | null> {
  return readEngineSessionEntry(store, sessionId, QWEN_CLI_SESSION_ENTRY_TYPE, isStored);
}

export function writeStoredQwenSession(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  data: StoredQwenSession,
): Promise<void> {
  return writeEngineSessionEntry(store, sessionId, QWEN_CLI_SESSION_ENTRY_TYPE, data);
}
