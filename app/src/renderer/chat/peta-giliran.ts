/**
 * Peta giliran untuk rail navigasi di tepi kanan panel chat (B07, T-133).
 * Fungsi murni: ItemChat → daftar titik giliran. Satu titik = satu pesan user;
 * klik titik menggulir ke balon pesan itu.
 */
import type { ItemChat } from './pesan'

export interface TitikGiliran {
  /** Id item chat pesan user (dipakai untuk mencari balon di DOM). */
  id: string
  /** Potongan teks pesan untuk pratinjau saat hover. */
  potongan: string
}

/** Panjang maksimal potongan pratinjau. */
const BATAS_POTONGAN = 120

/** Lebih dari segini, titik dibuat pipih (segmen) supaya rail tidak menjulang. */
export const BATAS_RAIL_PBIH = 30

/** Potongan singkat satu baris untuk pratinjau. */
export function potonganPratinjau(teks: string): string {
  const rapikan = teks.replace(/\s+/g, ' ').trim()
  if (rapikan.length <= BATAS_POTONGAN) return rapikan
  return `${rapikan.slice(0, BATAS_POTONGAN).trimEnd()}…`
}

/**
 * Daftar titik giliran dari item chat yang sudah dimuat.
 * Pesan user tanpa teks (lampiran saja) ditampilkan sebagai "[lampiran]".
 */
export function petaGiliran(items: readonly ItemChat[]): TitikGiliran[] {
  const hasil: TitikGiliran[] = []
  for (const item of items) {
    if (item.jenis !== 'user') continue
    const teks = item.teks.trim() === '' ? '[lampiran]' : item.teks
    hasil.push({ id: item.id, potongan: potonganPratinjau(teks) })
  }
  return hasil
}
