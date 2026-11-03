/**
 * Migrasi bernomor untuk database yang sudah terpasang.
 * Database baru tidak memakai daftar ini: langsung `schema.sql` (lihat koneksi.ts).
 *
 * Aturan: tambah entri baru, jangan ubah entri yang sudah dirilis.
 */
export interface Migrasi {
  versi: number
  nama: string
  sql: string
}

/** v1 = `schema.sql`. Belum ada migrasi tambahan. */
export const MIGRASI: Migrasi[] = []
