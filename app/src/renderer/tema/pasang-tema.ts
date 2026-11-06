/** Menyentuh DOM: memasang tema yang mengikuti sistem operasi (T-027, T-093). */
import { temaSistem, type Tema } from './tema'

const MEDIA_GELAP = '(prefers-color-scheme: dark)'

/** Tema sistem sekarang. */
export function bacaTema(): Tema {
  return temaSistem(window.matchMedia(MEDIA_GELAP).matches)
}

/** Pasang tema ke `<html data-theme>`; seluruh token warna ikut berganti. */
export function terapkanTema(t: Tema): void {
  document.documentElement.dataset.theme = t
}

/** Ikuti perubahan tema sistem selama aplikasi terbuka. Mengembalikan fungsi untuk berhenti. */
export function ikutiTemaSistem(): () => void {
  const media = window.matchMedia(MEDIA_GELAP)
  const saatBerubah = (): void => terapkanTema(temaSistem(media.matches))
  media.addEventListener('change', saatBerubah)
  return () => media.removeEventListener('change', saatBerubah)
}
