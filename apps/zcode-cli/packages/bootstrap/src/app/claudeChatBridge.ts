/** Daftar chat Claude aktif per sesi supaya perintah `stop` v4 bisa menghentikan giliran (T-220). */
import type { SessionId } from "@zcode/contracts";

const aktif = new Map<SessionId, () => void>();

export function daftarkanHentikanClaude(sessionId: SessionId, hentikan: () => void): () => void {
  aktif.set(sessionId, hentikan);
  return () => {
    if (aktif.get(sessionId) === hentikan) aktif.delete(sessionId);
  };
}

export function hentikanClaude(sessionId: SessionId): boolean {
  const hentikan = aktif.get(sessionId);
  if (!hentikan) return false;
  hentikan();
  return true;
}
