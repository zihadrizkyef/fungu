// Fungu: Esc menarik kembali pesan yang masih menunggu disisipkan ke giliran berjalan
// (docs/fungu/esc-stop-dan-batal-edit.md#esc-menarik-pesan-yang-menunggu).
import type { CommandAck, QueueItem } from "@zcode/shared/zcode-protocol-v4";
import { isConversationSelectionReference } from "@/lib/conversationSelectionReference.js";
import { createUuid } from "@zcode/shared";
import { parseComposerPromptContexts } from "@/v4/composer/composerPromptContexts.js";
import { v4QueuedCommandText } from "@/v4/slashCommands.js";

/** Permintaan sekali pakai ke composer: isi pesan yang sudah dihapus dari antrean. */
export interface WithdrawnInputRequest {
  requestId: number;
  sessionId: string;
  items: readonly QueueItem[];
}

export function withdrawablePendingGuides(items: readonly QueueItem[]): QueueItem[] {
  return items.filter(
    (item) =>
      item.delivery.admitted === "guide" &&
      item.kind !== "compact" &&
      item.dispatch.state === "queued" &&
      !item.editLock,
  );
}

/**
 * Hapus satu per satu dan kembalikan hanya yang benar-benar terhapus: `noop` berarti model sudah
 * memakai pesannya, jadi tidak boleh muncul lagi di composer.
 */
export async function deletePendingGuides(
  items: readonly QueueItem[],
  readRevision: () => number,
  deleteItem: (queueItemId: string, baseRevision: number) => Promise<CommandAck>,
): Promise<QueueItem[]> {
  const deleted: QueueItem[] = [];
  let decidedRevision = 0;
  for (const item of items) {
    // deleteQueueItem memakai CAS dan proyeksi bisa tertinggal dari ACK, jadi ambil yang terbaru.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const ack = await deleteItem(item.queueItemId, Math.max(readRevision(), decidedRevision));
      decidedRevision = ack.revisionAtDecision;
      if (ack.status === "stale") continue;
      if (ack.status === "accepted") deleted.push(item);
      break;
    }
  }
  return deleted;
}

/**
 * Teks, lampiran, dan kutipan gabungan sesuai urutan kirim. Hanya kutipan yang dipisah menjadi chip;
 * blok konteks lain tetap di teks supaya isi yang dikirim ulang tidak berkurang.
 */
export function withdrawnInputContent(
  items: readonly QueueItem[],
  sessionId: string,
  workspace: { workspacePath: string; workspaceIdentity?: string },
) {
  const parts = items.map((item) => {
    const text = v4QueuedCommandText(
      item.kind === "sendGoalCommand" ? "sendGoalCommand" : "sendText",
      item.text,
    );
    const parsed = parseComposerPromptContexts(text, workspace);
    const onlySelections =
      parsed.codeComments.length === 0 &&
      parsed.webElements.length === 0 &&
      parsed.pptxElements.length === 0 &&
      parsed.pluginUiContexts.length === 0;
    return {
      text: onlySelections ? parsed.visibleContent : text,
      quotes: item.conversationQuotes ?? (onlySelections ? parsed.conversationSelections : []),
    };
  });
  return {
    text: parts
      .map((part) => part.text)
      .filter(Boolean)
      .join("\n\n"),
    attachments: items.flatMap((item) => item.attachments),
    quotes: parts.flatMap((part) =>
      part.quotes.map((quote) =>
        isConversationSelectionReference(quote)
          ? quote
          : {
              ...quote,
              id: createUuid(),
              sourceSessionId: sessionId,
              sourceRowId: 0,
              contentType: "user" as const,
            },
      ),
    ),
  };
}
