/**
 * Penempelan gulir panel chat (T-114).
 * Pesan baru ikut menempel ke bawah hanya selama user masih di dasar percakapan;
 * begitu user menggeser ke atas untuk membaca, posisinya tidak boleh direbut agent.
 */

/** Jarak maksimal dari dasar yang masih dianggap "menempel di bawah" (px). */
export const TOLERANSI_DASAR = 24

/** Apakah posisi gulir sedang (hampir) di dasar kotak percakapan? */
export function diDasar(scrollTop: number, scrollHeight: number, clientHeight: number): boolean {
  return scrollHeight - (scrollTop + clientHeight) <= TOLERANSI_DASAR
}
