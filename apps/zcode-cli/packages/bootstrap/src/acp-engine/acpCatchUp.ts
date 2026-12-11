/**
 * Cross-engine context bridge untuk mesin ACP (docs/fungu/mesin-luar-agnostik.md; helper
 * generik di ../external-engine/catchUp.ts). Mesin ACP menyimpan riwayatnya sendiri di dalam
 * sesinya; giliran yang dijawab mesin lain sejak giliran terakhir engine ini dikirim sebagai
 * satu blok `<conversation_catch_up>` di depan prompt. Tidak ada yang disimpan baru.
 *
 * Pesan milik engine dikenali dari `info.agent` (= `AcpEngineDescriptor.agentName`), jadi
 * fungsi di sini generik tanpa cabang provider.
 */
import type { MessageWithParts, SessionId, SessionStorePort } from "@zcode/contracts";
import {
  catchUpLabel,
  catchUpMessageText,
  formatCatchUpEntries,
  selectMessagesAfterOwn,
} from "../external-engine/index.js";

function format(messages: readonly MessageWithParts[]): string | undefined {
  return formatCatchUpEntries(
    messages.flatMap((message) => {
      const text = catchUpMessageText(message);
      return text ? [{ label: catchUpLabel(message), text }] : [];
    }),
  );
}

/**
 * Giliran yang belum dilihat engine ini: semua pesan setelah pesan miliknya yang terakhir,
 * atau seluruh riwayat bila `includeAll` (`session/load` gagal sehingga engine kehilangan
 * konteks lamanya).
 */
export async function buildAcpCatchUp(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  agentName: string,
  includeAll = false,
): Promise<string | undefined> {
  if (!store) return undefined;
  const messages = await store.messages({ sessionID: sessionId });
  return format(
    selectMessagesAfterOwn(messages, (m) => !includeAll && m.info.agent === agentName),
  );
}

/**
 * Giliran engine ini yang belum dilihat runtime ZCode: pesan miliknya setelah pesan terakhir
 * engine lain, dibuat setelah `runtimeSeenUntil` (yang lebih lama sudah dihidrasi saat cold
 * resume).
 */
export async function buildAcpRuntimeCatchUp(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  agentName: string,
  runtimeSeenUntil: number,
): Promise<string | undefined> {
  if (!store) return undefined;
  const messages = await store.messages({ sessionID: sessionId });
  return format(
    selectMessagesAfterOwn(messages, (m) => m.info.agent !== agentName, runtimeSeenUntil, true),
  );
}
