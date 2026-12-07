// Fungu: port `openChildSession` untuk subagent mesin luar (docs/fungu/subagent-panel-claude.md, H3).
// Host membuat record sesi anak di session store lalu menyediakan jalur append event anak.
import type { SessionEvent, SessionId, SessionStorePort, TraceContext } from "@zcode/contracts";
import type {
  ExternalChildSessionHandle,
  ExternalChildSessionInput,
} from "../external-engine/index.js";

export interface ExternalChildSessionOpenerDeps {
  parentSessionId: SessionId;
  sessionStore: SessionStorePort;
  /** appendEvent runtime induk; event store berkunci per sessionId (docs/fungu/subagent-panel-claude-tasks.md P0 #8). */
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
}

/**
 * Membuat opener `openChildSession` milik satu sesi induk.
 *
 * Record anak dibuat di sini **sebelum** event apa pun di-append: `seedSubagents` di
 * product-projection hanya menerima `SubagentSpawned.childSessionId` yang record-nya sudah ada
 * di session store. Karena itu pemanggil port harus memanggil fungsi ini lebih dulu, baru
 * meng-append event induk.
 */
export function createExternalChildSessionOpener(
  deps: ExternalChildSessionOpenerDeps,
): (input: ExternalChildSessionInput) => Promise<ExternalChildSessionHandle> {
  return async (input) => {
    const existing = await deps.sessionStore.getSession(input.childSessionId);
    if (existing) {
      // Idempoten: pemanggilan ulang dengan id anak yang sama tidak membuat record kedua.
      if (existing.parentID !== deps.parentSessionId) {
        throw new Error("child session id already used by another parent");
      }
      return {
        sessionId: input.childSessionId,
        appendEvent: (event, traceContext) => deps.appendEvent(event, traceContext),
      };
    }

    const parent = await deps.sessionStore.getSession(deps.parentSessionId);
    if (!parent) {
      throw new Error("parent session not persisted");
    }

    await deps.sessionStore.createSession({
      id: input.childSessionId,
      projectID: parent.projectID,
      workspaceID: parent.workspaceID,
      parentID: deps.parentSessionId,
      traceID: input.traceContext.traceId,
      taskType: "subagent_child",
      slug: String(input.childSessionId),
      directory: parent.directory,
      path: parent.path,
      title: input.title,
      titleSource: "first_input",
      version: parent.version,
      permission: parent.permission,
    });

    return {
      sessionId: input.childSessionId,
      appendEvent: (event, traceContext) => deps.appendEvent(event, traceContext),
    };
  };
}
