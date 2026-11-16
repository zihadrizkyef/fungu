/**
 * Jembatan izin Claude CLI (T-211/K-48): menyalurkan jawaban `resolveInteraction` dari UI
 * ke proses `claude` yang menunggu `can_use_tool`. Satu zcode-cli bisa memegang beberapa
 * sesi, jadi penjawab disimpan per `interactionId`, bukan singleton global.
 */
export const CLAUDE_PERMISSION_PREFIX = "claude:";

export interface JawabanIzinClaudeUi {
  optionId?: string;
  freeText?: string;
  action?: "accept" | "decline" | "cancel";
  /** Jawaban terstruktur dari AskUserQuestion (T-217). */
  content?: Record<string, unknown>;
}

type Penjawab = (jawaban: JawabanIzinClaudeUi) => void;

const daftarPenjawab = new Map<string, Penjawab>();

/** Daftarkan penjawab satu permintaan izin. Mengembalikan fungsi pembatal. */
export function daftarkanPenjawabIzinClaude(interactionId: string, penjawab: Penjawab): () => void {
  daftarPenjawab.set(interactionId, penjawab);
  return () => {
    if (daftarPenjawab.get(interactionId) === penjawab) daftarPenjawab.delete(interactionId);
  };
}

/**
 * Dipanggil oleh handler `resolveInteraction`. `true` bila interaksi ini milik Claude dan
 * jawaban sudah disalurkan; caller harus berhenti memakai broker izin upstream.
 */
export function jawabIzinClaude(interactionId: string, jawaban: JawabanIzinClaudeUi): boolean {
  if (!interactionId.startsWith(CLAUDE_PERMISSION_PREFIX)) return false;
  const penjawab = daftarPenjawab.get(interactionId);
  if (!penjawab) return false;
  penjawab(jawaban);
  return true;
}
