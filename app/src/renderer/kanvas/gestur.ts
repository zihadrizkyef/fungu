/** Aturan gestur kanvas: trackpad vs mouse → geser atau zoom. Murni, tanpa DOM. */

export interface Kamera {
  x: number
  y: number
  k: number
}

/** Bagian dari WheelEvent yang dipakai, supaya mudah dites. */
export interface InputRoda {
  deltaX: number
  deltaY: number
  deltaMode: number
  ctrlKey: boolean
  shiftKey: boolean
  /** Posisi kursor relatif ke kiri-atas kanvas. */
  px: number
  py: number
}

export const ZOOM_MIN = 0.15
export const ZOOM_MAX = 3

const DELTA_MODE_PIKSEL = 0
const PIKSEL_PER_BARIS = 16
/** Kecepatan zoom: pinch trackpad halus, roda mouse per-klik lebih kasar. */
const LAJU_ZOOM_PINCH = 0.01
const LAJU_ZOOM_RODA = 0.0015

/**
 * Tebak asal roda. Roda mouse biasanya melapor kelipatan besar bulat dan tanpa deltaX
 * (atau per baris); trackpad melapor delta kecil/berkoma dan sering ada deltaX.
 */
export function rodaMouse(e: Pick<InputRoda, 'deltaX' | 'deltaY' | 'deltaMode'>): boolean {
  if (e.deltaMode !== DELTA_MODE_PIKSEL) return true
  return e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50
}

export function batasiZoom(k: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k))
}

/** Zoom dengan titik (px, py) tetap di bawah kursor. */
export function zoomDi(kam: Kamera, faktor: number, px: number, py: number): Kamera {
  const k = batasiZoom(kam.k * faktor)
  const f = k / kam.k
  return { k, x: px - (px - kam.x) * f, y: py - (py - kam.y) * f }
}

export function geser(kam: Kamera, dx: number, dy: number): Kamera {
  return { ...kam, x: kam.x + dx, y: kam.y + dy }
}

/**
 * Kamera setelah layar kanvas berubah ukuran (mis. panel chat dibuka atau ditarik lebarnya):
 * titik dunia di tengah layar tetap di tengah, jadi isi kanvas bergeser setengah selisihnya.
 */
export function sesuaikanUkuran(
  kam: Kamera,
  dari: { w: number; h: number },
  ke: { w: number; h: number }
): Kamera {
  return geser(kam, (ke.w - dari.w) / 2, (ke.h - dari.h) / 2)
}

/**
 * Terapkan satu event roda ke kamera:
 * - Ctrl (juga pinch trackpad, yang dilaporkan Chromium sebagai Ctrl+roda) → zoom;
 * - mouse: roda = atas/bawah, Shift+roda = kiri/kanan;
 * - trackpad: dua jari geser ke segala arah.
 */
export function terapkanRoda(kam: Kamera, e: InputRoda): Kamera {
  const skala = e.deltaMode === 1 ? PIKSEL_PER_BARIS : e.deltaMode === 2 ? 800 : 1
  let dx = e.deltaX * skala
  let dy = e.deltaY * skala

  if (e.ctrlKey) {
    const laju = rodaMouse(e) ? LAJU_ZOOM_RODA : LAJU_ZOOM_PINCH
    return zoomDi(kam, Math.exp(-dy * laju), e.px, e.py)
  }
  // Beberapa platform sudah menukar Shift+roda jadi deltaX, sebagian belum.
  if (e.shiftKey && dx === 0) {
    dx = dy
    dy = 0
  }
  return geser(kam, -dx, -dy)
}
