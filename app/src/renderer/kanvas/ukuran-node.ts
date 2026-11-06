/** Aturan ubah ukuran kartu dengan mouse (T-092): sisi mana yang bergerak dan batasnya. Murni, tanpa DOM. */
import { LEBAR_KARTU_MIN, TINGGI_KARTU_MIN } from '@shared/konstanta'
import type { Kotak } from './tata-letak'

/** Delapan pegangan: empat tepi dan empat pojok. */
export const SISI_UKURAN = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const
export type SisiUkuran = (typeof SISI_UKURAN)[number]

export const adalahSisi = (v: unknown): v is SisiUkuran =>
  typeof v === 'string' && (SISI_UKURAN as readonly string[]).includes(v)

export interface HasilUkuran {
  /** Kotak baru di koordinat dunia (sisi yang ditarik bergerak, sisi lawannya diam). */
  kotak: Kotak
  /** Tinggi yang perlu disimpan; null = mengikuti isi. */
  tinggi: number | null
}

/**
 * Hitung kotak baru saat `sisi` ditarik sejauh (dx, dy) px dunia.
 * - Tepi kanan/bawah: tepi kiri/atas diam. Tepi kiri/atas: tepi kanan/bawah diam, jadi posisi ikut bergeser.
 * - Lebar tidak kurang dari `LEBAR_KARTU_MIN`; tinggi tidak kurang dari isi (`tinggiIsi(lebar)`).
 * - `tinggiAtur` = tinggi yang pernah diatur user; dipakai selama tinggi tidak ikut ditarik.
 */
export function ubahUkuran(
  awal: Kotak,
  sisi: SisiUkuran,
  dx: number,
  dy: number,
  tinggiAtur: number | null,
  tinggiIsi: (lebar: number) => number
): HasilUkuran {
  let { x, w } = awal
  if (sisi.includes('e')) w = Math.max(LEBAR_KARTU_MIN, Math.round(awal.w + dx))
  if (sisi.includes('w')) {
    w = Math.max(LEBAR_KARTU_MIN, Math.round(awal.w - dx))
    x = awal.x + awal.w - w
  }
  const isi = Math.max(TINGGI_KARTU_MIN, tinggiIsi(w))
  let y = awal.y
  let h: number
  let atur = tinggiAtur
  if (sisi.includes('s')) {
    h = Math.max(isi, Math.round(awal.h + dy))
    atur = h > isi ? h : null
  } else if (sisi.includes('n')) {
    h = Math.max(isi, Math.round(awal.h - dy))
    y = awal.y + awal.h - h
    atur = h > isi ? h : null
  } else {
    // Hanya lebar yang berubah: tinggi mengikuti isi baru, tapi tidak kurang dari yang pernah diatur.
    h = Math.max(isi, atur ?? 0)
  }
  return { kotak: { x, y, w, h }, tinggi: atur }
}
