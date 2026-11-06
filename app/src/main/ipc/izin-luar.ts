/**
 * Izin per berkas gambar di luar folder kerja chat (T-087, opsi C): user mengklik
 * "Izinkan" pada kartu berkas, dan hanya berkas itu yang boleh ditampilkan, dibuka, dan
 * diunduh untuk chat tersebut. Disimpan di memori main selama Fungu terbuka (bukan di DB,
 * bukan di renderer), jadi teks jawaban agent tidak bisa memberi izin sendiri.
 *
 * Murni: tidak menyentuh Electron.
 */

import fs from 'node:fs'
import path from 'node:path'
import { BATAS_GAMBAR_BYTES, ekstensiGambarDariJalur } from '@shared/gambar'
import { BerkasError, kunciJalur } from './berkas-aturan'

const izin = new Map<number, Set<string>>()

/** Himpunan izin chat ini (kosong bila belum ada); hanya dibaca oleh pemeriksa path. */
export function izinChat(nodeId: number): ReadonlySet<string> {
  return izin.get(nodeId) ?? new Set<string>()
}

/** Buang semua izin (dipakai test). */
export function resetIzinLuar(): void {
  izin.clear()
}

export interface DepIzin {
  statFn?: (p: string) => { isFile(): boolean; size: number } | null
  realpathFn?: (p: string) => string | null
}

const statAsli = (p: string): { isFile(): boolean; size: number } | null => {
  try {
    return fs.statSync(p)
  } catch {
    return null
  }
}
const realpathAsli = (p: string): string | null => {
  try {
    return fs.realpathSync.native(p)
  } catch {
    return null
  }
}

/**
 * Catat izin untuk satu berkas gambar. Syarat: path absolut, berkasnya ada, berekstensi
 * gambar yang dikenal, dan di bawah batas ukuran. Yang dicatat adalah path nyata
 * (symlink sudah diselesaikan), jadi tautan tidak bisa dipakai membelokkan izin.
 */
export function izinkanBerkasLuar(
  nodeId: number,
  jalur: string,
  dep: DepIzin = {}
): { path: string } {
  const mentah = jalur.trim()
  if (mentah === '' || !path.isAbsolute(mentah)) {
    throw new BerkasError('jalur', 'Hanya path lengkap yang bisa diizinkan.')
  }
  if (ekstensiGambarDariJalur(mentah) === null) {
    throw new BerkasError('jalur', 'Hanya berkas gambar yang bisa diizinkan.')
  }
  const stat = (dep.statFn ?? statAsli)(mentah)
  if (!stat) throw new BerkasError('tidak_ada', `Berkas "${jalur}" tidak ditemukan.`)
  if (!stat.isFile()) throw new BerkasError('bukan_berkas', `"${jalur}" bukan berkas.`)
  if (stat.size > BATAS_GAMBAR_BYTES) {
    throw new BerkasError('gagal', 'Gambarnya terlalu besar untuk diizinkan.')
  }
  const nyata = (dep.realpathFn ?? realpathAsli)(mentah) ?? mentah
  const himpunan = izin.get(nodeId) ?? new Set<string>()
  himpunan.add(kunciJalur(nyata))
  izin.set(nodeId, himpunan)
  return { path: nyata }
}
