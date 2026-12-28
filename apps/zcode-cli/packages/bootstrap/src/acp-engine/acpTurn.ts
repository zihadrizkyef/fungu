/**
 * Turn-shape types of the generic ACP engine layer (docs/fungu/mesin-luar-agnostik.md): the
 * tracked turn (anchor for every event emitted from its stream) and one tool call as an ACP
 * agent reports it. Per-engine runtimes alias these shapes; engine-specific facts travel
 * through the stream hooks, never through extra fields here.
 */
import type { PartId } from "@zcode/contracts";
import { CHAT_IMAGE_HINT } from "@zcode/shared/chat-image-hint";
import type { ExternalActiveTurn } from "../external-engine/index.js";

/** One tracked turn: the shared external-engine turn shape (external-engine/turn.ts). */
export type AcpActiveTurn = ExternalActiveTurn;

/** A tool call as tracked between `tool_call`, its updates, and the permission request. */
export interface AcpToolRecord {
  partId: PartId;
  startedAt: number;
  /** Fungu tool name (`Read`, `Bash`, ...) once known. */
  tool: string;
  input: Record<string, unknown>;
  /** Tingkat akses hasil pemetaan per engine; dipakai baris tool pending di UI. */
  readOnly: boolean;
  /** Identitas tool dari pesan ACP (nama/kind/judul per engine), disimpan agar bisa
   * dipetakan ulang saat input aslinya tiba (banyak agen mengisi `rawInput` menyusul). */
  name: string | undefined;
  kind: string | undefined;
  title: string | undefined;
  rawInput: Record<string, unknown>;
  locations: string[];
  /** `ToolCallScheduled`/`Started` already emitted; deferred until the real input is known. */
  emitted: boolean;
  /** `ToolCallResult` already emitted. */
  finished: boolean;
}

/**
 * ACP tidak punya saluran system prompt, jadi petunjuk gambar menumpang di prompt pertama tiap
 * proses (docs/fungu/gambar-di-chat.md). Command `/...` harus tetap berada di awal teks.
 */
export function createImageHintPrefixer(): (proc: object, text: string) => string {
  const hinted = new WeakSet<object>();
  return (proc, text) => {
    if (hinted.has(proc) || text.startsWith("/")) return text;
    hinted.add(proc);
    return `<fungu_display_hint>${CHAT_IMAGE_HINT}</fungu_display_hint>\n\n${text}`;
  };
}
