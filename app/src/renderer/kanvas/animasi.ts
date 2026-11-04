/** Animasi kanvas (K-09): easing dan interpolasi murni, tanpa DOM. Gestur tidak lewat sini. */
import type { Kamera } from './gestur'

/** Lama semua perpindahan, sama dengan mockup (±0,4 detik). */
export const DURASI_MS = 400

/** Easing in-out kubik, sama dengan `ease` di mockup. */
export function easeInOut(t: number): number {
  const u = Math.min(1, Math.max(0, t))
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
}

/** Seberapa jauh animasi sudah berjalan (0..1), mentok di 1 kalau durasi 0. */
export function kemajuan(berlalu: number, durasi: number = DURASI_MS): number {
  return durasi <= 0 ? 1 : Math.min(1, Math.max(0, berlalu / durasi))
}

/** Kamera di antara `a` dan `b`; zoom diinterpolasi secara geometris supaya terasa rata. */
export function campurKamera(a: Kamera, b: Kamera, t: number): Kamera {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    k: a.k * Math.pow(b.k / a.k, t)
  }
}

export function samaKamera(a: Kamera, b: Kamera): boolean {
  return a.x === b.x && a.y === b.y && a.k === b.k
}
