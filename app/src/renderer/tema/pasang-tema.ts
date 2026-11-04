/** Menyentuh DOM: memasang tema dan menyimpan pilihannya (T-027). */
import { KUNCI_TEMA, temaDari, type Tema } from './tema'

/** Tema terakhir yang dipilih user; terang kalau belum pernah dipilih. */
export function bacaTema(): Tema {
  try {
    return temaDari(localStorage.getItem(KUNCI_TEMA))
  } catch {
    return 'terang'
  }
}

/** Pasang tema ke `<html data-theme>`; seluruh token warna ikut berganti. */
export function terapkanTema(t: Tema): void {
  document.documentElement.dataset.theme = t
}

export function simpanTema(t: Tema): void {
  try {
    localStorage.setItem(KUNCI_TEMA, t)
  } catch {
    // localStorage bisa ditolak (mode privat); tema tetap jalan untuk sesi ini.
  }
}
