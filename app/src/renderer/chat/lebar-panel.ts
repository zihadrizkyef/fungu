/**
 * Lebar panel samping (chat / daftar chat) yang bisa ditarik user di tepi kirinya (T-074).
 * Fungsi murni; pembacaan/penyimpanan `localStorage` dilakukan pemanggil.
 */

export const LEBAR_PANEL_AWAL = 440
export const LEBAR_PANEL_MIN = 320
export const LEBAR_PANEL_MAKS = 900
/** Kunci `localStorage` untuk mengingat lebar pilihan user. */
export const KUNCI_LEBAR_PANEL = 'fungu:lebar-panel'

/** Lebar yang masuk akal untuk jendela selebar ini: minimal 320, maksimal 70% jendela. */
export function batasiLebar(lebar: number, lebarJendela: number): number {
  const maks = Math.max(LEBAR_PANEL_MIN, Math.min(LEBAR_PANEL_MAKS, Math.round(lebarJendela * 0.7)))
  const bulat = Math.round(Number.isFinite(lebar) ? lebar : LEBAR_PANEL_AWAL)
  return Math.min(maks, Math.max(LEBAR_PANEL_MIN, bulat))
}

/** Lebar setelah pointer digeser `geserX` px: menyeret ke kiri melebarkan panel. */
export function lebarSaatSeret(awal: number, geserX: number, lebarJendela: number): number {
  return batasiLebar(awal - geserX, lebarJendela)
}

/** Lebar dari nilai tersimpan; kembali ke bawaan bila belum pernah diatur atau isinya rusak. */
export function lebarTersimpan(mentah: string | null, lebarJendela: number): number {
  const angka = mentah === null || mentah.trim() === '' ? Number.NaN : Number(mentah)
  return batasiLebar(Number.isFinite(angka) ? angka : LEBAR_PANEL_AWAL, lebarJendela)
}
