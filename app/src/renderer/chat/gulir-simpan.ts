/**
 * Ingat posisi gulir per chat (B10, T-133). Angka posisi disimpan di `localStorage`
 * dengan kunci `fungu:gulir:<id chat>`. Fungsi murni di sini; penulisan/pembacaan
 * `localStorage` dilakukan pemanggil (pola yang sama dengan lebar-panel.ts).
 */

/** Kunci `localStorage` untuk posisi gulir chat dengan id tertentu. */
export function kunciGulir(id: number): string {
  return `fungu:gulir:${id}`
}

/** Posisi gulir dari nilai tersimpan; `null` bila belum pernah disimpan atau isinya rusak. */
export function posisiTersimpan(mentah: string | null): number | null {
  if (mentah === null || mentah.trim() === '') return null
  const angka = Number(mentah)
  return Number.isFinite(angka) && angka >= 0 ? Math.round(angka) : null
}
