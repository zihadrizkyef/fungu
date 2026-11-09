/**
 * Penyaring daftar pilihan di chip komposer (T-131, GAP-FITUR A42).
 *
 * Murni: hanya menyaring dan menggeser sorotan, tanpa React/DOM. Dipakai `PilihChip` untuk
 * kolom cari di atas daftar model/effort.
 */

/** Satu pilihan yang bisa dicari; `ket` = keterangan pendukung (ikut dicocokkan). */
export interface OpsiCari {
  nilai: string
  label: string
  ket?: string
}

const normal = (teks: string): string => teks.trim().toLowerCase()

/**
 * Saring pilihan: semua kata di kueri harus muncul di nama, keterangan, atau nilai pilihan.
 * Kueri kosong = semua pilihan, urutan asli tidak diubah.
 */
export function saringOpsi<T extends OpsiCari>(opsi: readonly T[], kueri: string): T[] {
  const kata = normal(kueri)
    .split(/\s+/)
    .filter((k) => k !== '')
  if (kata.length === 0) return [...opsi]
  return opsi.filter((o) => {
    const teks = normal(`${o.label} ${o.ket ?? ''} ${o.nilai}`)
    return kata.every((k) => teks.includes(k))
  })
}

/** Indeks pilihan bernilai `nilai`; -1 bila tidak ada. */
export function indeksPilih(opsi: readonly OpsiCari[], nilai: string): number {
  return opsi.findIndex((o) => o.nilai === nilai)
}

/**
 * Geser sorotan dengan panah ↑ / ↓ dan berputar di ujung daftar.
 * `indeks` -1 = belum ada yang disorot: ↓ mulai dari atas, ↑ mulai dari bawah.
 */
export function geserPilih(indeks: number, arah: -1 | 1, jumlah: number): number {
  if (jumlah <= 0) return -1
  if (indeks < 0) return arah === 1 ? 0 : jumlah - 1
  return (indeks + arah + jumlah) % jumlah
}

/** Teks jumlah di kepala daftar, mis. `6 model`. */
export function teksJumlah(jumlah: number, satuan: string): string {
  return `${jumlah} ${satuan}`
}
