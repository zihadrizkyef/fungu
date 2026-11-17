/**
 * Penyimpanan `session_id` Claude untuk `--resume` (T-212). Memakai entri generik di session
 * store CLI, jadi tidak ada tabel/kolom upstream baru. Entri hilang = chat Claude baru.
 */
import type { SessionId, SessionStorePort } from "@zcode/contracts";
import { KUNCI_ENTRY_SESI_CLAUDE } from "./claudeChatSession.js";

export interface DataSesiClaude {
  sessionId: string;
  model?: string;
  effort?: string | null;
  /**
   * K-86/T-234: chat hasil fork. Anak harus memakai `--resume <id induk> --fork-session`
   * sekali pada giliran pertama. `simpanSesiClaude` menimpa entri ini dengan id CLI baru
   * setelah `system/init`, sehingga penanda otomatis hilang untuk giliran berikutnya.
   */
  forkDariInduk?: boolean;
}

export async function bacaSesiClaude(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
): Promise<DataSesiClaude | null> {
  if (!store?.sessionEntries) return null;
  try {
    const entri = await store.sessionEntries({
      sessionID: sessionId,
      type: KUNCI_ENTRY_SESI_CLAUDE,
    });
    const data = entri.at(-1)?.data as DataSesiClaude | undefined;
    return data && typeof data.sessionId === "string" ? data : null;
  } catch {
    return null;
  }
}

export async function simpanSesiClaude(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  data: DataSesiClaude,
): Promise<void> {
  if (!store?.saveSessionEntry) return;
  await store.saveSessionEntry({
    id: `${KUNCI_ENTRY_SESI_CLAUDE}:${sessionId}`,
    sessionID: sessionId,
    type: KUNCI_ENTRY_SESI_CLAUDE,
    time: { created: Date.now(), updated: Date.now() },
    data,
  });
}
