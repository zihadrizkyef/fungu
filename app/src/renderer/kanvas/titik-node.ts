/** Letak node baru dari klik di kanvas (T-073). Murni, tanpa DOM. */
import type { Kamera } from './gestur'
import type { Geser } from './seret-node'
import type { Kotak } from './tata-letak'

/** Titik dunia (koordinat kanvas) dari posisi layar relatif ke kiri-atas kanvas. */
export function titikDunia(kam: Kamera, px: number, py: number): Geser {
  return { x: (px - kam.x) / kam.k, y: (py - kam.y) / kam.k }
}

/** Offset geser supaya pusat kotak jatuh tepat di titik dunia. */
export function offsetKeTitik(kotak: Kotak, titik: Geser): Geser {
  return { x: titik.x - (kotak.x + kotak.w / 2), y: titik.y - (kotak.y + kotak.h / 2) }
}
