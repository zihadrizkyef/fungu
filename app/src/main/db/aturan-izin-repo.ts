import type { AturanIzin } from '@shared/izin-aturan'
import { barisBanyak, jalankan } from './koneksi'

/** Aturan izin tersimpan: identik dengan `AturanIzin` + id baris dan folder proyeknya. */
export interface AturanIzinTersimpan extends AturanIzin {
  id: number
  folder: string
  dibuat: string
}

/** Semua aturan satu folder kerja, terlama dulu supaya daftarnya stabil. */
export function daftarAturanIzin(folder: string): AturanIzinTersimpan[] {
  return barisBanyak<AturanIzinTersimpan>(
    'SELECT id, folder, alat, pola, dibuat FROM aturan_izin WHERE folder = ? ORDER BY id',
    folder
  )
}

/**
 * Tambah satu aturan; pola sama yang sudah ada diabaikan (bukan galat). Perintah "boleh
 * selalu untuk proyek ini" dari kartu izin lewat sini.
 */
export function tambahAturanIzin(folder: string, alat: string, pola: string): AturanIzinTersimpan {
  jalankan(
    'INSERT OR IGNORE INTO aturan_izin (folder, alat, pola) VALUES (?, ?, ?)',
    folder,
    alat.trim(),
    pola.trim()
  )
  const baris = barisBanyak<AturanIzinTersimpan>(
    'SELECT id, folder, alat, pola, dibuat FROM aturan_izin WHERE folder = ? AND alat = ? AND pola = ?',
    folder,
    alat.trim(),
    pola.trim()
  )
  return baris[0]!
}

/** Hapus satu aturan; `false` bila id-nya tidak ada (sudah terhapus dari dialog lain). */
export function hapusAturanIzin(id: number): boolean {
  const sisa = barisBanyak<{ id: number }>('SELECT id FROM aturan_izin WHERE id = ?', id)
  if (sisa.length === 0) return false
  jalankan('DELETE FROM aturan_izin WHERE id = ?', id)
  return true
}
