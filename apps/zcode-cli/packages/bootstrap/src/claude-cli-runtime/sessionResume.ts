/**
 * Stores the Claude `session_id` for `--resume` as a generic session-store entry, so no
 * upstream table or column changes. A missing entry means a fresh Claude chat.
 */
import { CLAUDE_SESSION_ENTRY_TYPE } from "@zcode/shared/claude-cli";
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
