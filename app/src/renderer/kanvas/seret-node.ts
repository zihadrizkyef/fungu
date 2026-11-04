/** Aturan seret node: ambang gerak, hitung offset, dan pemasangan offset ke tata letak. Murni, tanpa DOM. */
import type { Kotak, TataLetak } from './tata-letak'

/** Offset hasil seret, relatif ke tata letak otomatis (kolom `geser_x`/`geser_y`). */
export interface Geser {
  x: number
  y: number
}

/** Jarak layar (px) yang harus dilewati sebelum tekan dianggap seret, bukan klik (seperti mockup). */
export const AMBANG_SERET_PX = 3

export function lewatAmbang(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > AMBANG_SERET_PX
}

/** Offset baru: offset awal + gerak mouse (px layar) dibagi zoom. */
export function hitungGeser(awal: Geser, dxLayar: number, dyLayar: number, zoom: number): Geser {
  return { x: awal.x + dxLayar / zoom, y: awal.y + dyLayar / zoom }
}

/** Dibulatkan 0,1 px supaya yang tersimpan rapi. */
export function bulatkanGeser(g: Geser): Geser {
  return { x: Math.round(g.x * 10) / 10, y: Math.round(g.y * 10) / 10 }
}

/** Offset yang benar-benar menggeser kotak; nol berarti node ada di posisi tata letak. */
export function adaOffset(g: Geser): boolean {
  return g.x !== 0 || g.y !== 0
}

/** Node yang masih punya offset seret: bahan tombol "Rapikan posisi" (T-066). */
export function yangDigeser<T extends { geser_x: number; geser_y: number }>(daftar: T[]): T[] {
  return daftar.filter((n) => adaOffset({ x: n.geser_x, y: n.geser_y }))
}

/**
 * Geser kotak sesuai offset per node; node tanpa offset tidak berubah. Anak tidak ikut
 * (mockup: `dx`/`dy` per node); garis ikut karena memakai kotak. Lebar/tinggi total dibiarkan
 * dari tata letak dasar supaya kamera "pas layar" tidak melompat tiap selesai menyeret.
 */
export function terapkanGeser(tata: TataLetak, geser: ReadonlyMap<number, Geser>): TataLetak {
  if (geser.size === 0) return tata
  const kotak = new Map<number, Kotak>()
  for (const [id, k] of tata.kotak) {
    const g = geser.get(id)
    kotak.set(id, g && (g.x !== 0 || g.y !== 0) ? { ...k, x: k.x + g.x, y: k.y + g.y } : k)
  }
  return { ...tata, kotak }
}
