/**
 * Aturan menyimpan gambar jawaban agent (T-081): sumbernya harus `data:image/…` atau
 * berkas gambar yang ada di dalam folder kerja chat, dan ukurannya di bawah 32 MB.
 * Inti pemeriksaan path-nya sama dengan tautan berkas (T-082) lewat `selesaikanBerkas`,
 * jadi symlink dan folder tetangga tidak bisa dipakai untuk keluar folder.
 *
 * Murni: tidak menyentuh Electron, supaya bisa dites dengan folder sementara.
 */

import fs from 'node:fs'
import {
  BATAS_GAMBAR_BYTES,
  bacaDataUrlGambar,
  ekstensiDariMime,
  ekstensiGambarDariJalur,
  jalurDariUrlFile
} from '@shared/gambar'
import { selesaikanBerkas } from './berkas-aturan'

/** Alasan gambar ditolak; pesannya langsung bisa ditampilkan ke user. */
export class GambarError extends Error {
  constructor(
    readonly kode: 'sumber' | 'data' | 'ukuran' | 'bukan_gambar' | 'gagal',
    pesan: string
  ) {
    super(pesan)
    this.name = 'GambarError'
  }
}

/** Gambar yang sudah siap ditulis ke disk. */
export interface GambarSiapUnduh {
  isi: Buffer
  /** Ekstensi berkas tanpa titik (`png`, `jpg`, …). */
  ekstensi: string
}

export interface DepGambar {
  bacaBerkas?: (p: string) => Buffer | null
  ukuranBerkas?: (p: string) => number | null
  /** Berkas di luar folder kerja yang sudah diizinkan user (T-087). */
  izin?: ReadonlySet<string>
}

const bacaAsli = (p: string): Buffer | null => {
  try {
    return fs.readFileSync(p)
  } catch {
    return null
  }
}

const ukuranAsli = (p: string): number | null => {
  try {
    return fs.statSync(p).size
  } catch {
    return null
  }
}

/** Pesan batas ukuran; satu tempat supaya renderer dan main menyebut angka yang sama. */
export const PESAN_UKURAN = `Gambar lebih dari ${BATAS_GAMBAR_BYTES / (1024 * 1024)} MB, tidak bisa disimpan.`

/** `data:image/…;base64,…` → isi berkas. Selain data URL gambar ditolak. */
function dariDataUrl(sumber: string): GambarSiapUnduh {
  const data = bacaDataUrlGambar(sumber)
  if (data === null) {
    throw new GambarError('data', 'Sumber gambar bukan data URL gambar yang sah.')
  }
  const ekstensi = ekstensiDariMime(data.mime)
  if (ekstensi === null) {
    throw new GambarError('bukan_gambar', `Jenis gambar "${data.mime}" tidak dikenal.`)
  }
  // Perkirakan ukuran sebelum mengalokasikan buffer: base64 ≈ 4/3 ukuran asli.
  if (Math.floor((data.base64.length * 3) / 4) > BATAS_GAMBAR_BYTES) {
    throw new GambarError('ukuran', PESAN_UKURAN)
  }
  const isi = Buffer.from(data.base64, 'base64')
  if (isi.length === 0) throw new GambarError('data', 'Isi gambarnya kosong.')
  if (isi.length > BATAS_GAMBAR_BYTES) throw new GambarError('ukuran', PESAN_UKURAN)
  return { isi, ekstensi }
}

/**
 * Siapkan satu gambar dari jawaban agent untuk ditulis ke disk.
 * Sumber `http(s)`/`blob:` ditolak: Fungu tidak pernah mengunduh gambar dari internet (K-37).
 */
export function siapkanGambar(
  sumber: string,
  folderKerja: string | null | undefined,
  dep: DepGambar = {}
): GambarSiapUnduh {
  const mentah = sumber.trim()
  if (mentah === '') throw new GambarError('sumber', 'Sumber gambar kosong.')
  if (/^data:/i.test(mentah)) return dariDataUrl(mentah)
  if (/^(?:https?|wss?|blob|ftp):/i.test(mentah) || mentah.startsWith('//')) {
    throw new GambarError(
      'sumber',
      'Gambar dari internet tidak bisa disimpan: Fungu hanya menyimpan gambar yang ikut di jawaban atau berkas di folder kerja chat.'
    )
  }

  const jalur = /^file:/i.test(mentah) ? jalurDariUrlFile(mentah) : mentah
  if (jalur.trim() === '') throw new GambarError('sumber', 'Sumber gambar kosong.')

  // Folder kerja + path diperiksa di sini; pesan galatnya sudah ramah untuk user.
  let siap: { path: string }
  try {
    siap = selesaikanBerkas(folderKerja, jalur, null, dep.izin ? { izin: dep.izin } : {})
  } catch (e) {
    throw new GambarError('sumber', e instanceof Error ? e.message : String(e))
  }

  const ekstensi = ekstensiGambarDariJalur(siap.path)
  if (ekstensi === null) {
    throw new GambarError('bukan_gambar', `"${jalur}" bukan berkas gambar yang dikenal.`)
  }
  const ukuran = (dep.ukuranBerkas ?? ukuranAsli)(siap.path)
  if (ukuran === null) throw new GambarError('gagal', `Berkas "${jalur}" tidak bisa dibaca.`)
  if (ukuran > BATAS_GAMBAR_BYTES) throw new GambarError('ukuran', PESAN_UKURAN)

  const isi = (dep.bacaBerkas ?? bacaAsli)(siap.path)
  if (isi === null) throw new GambarError('gagal', `Berkas "${jalur}" tidak bisa dibaca.`)
  if (isi.length === 0) throw new GambarError('gagal', `Berkas "${jalur}" kosong.`)
  return { isi, ekstensi }
}

/** Label jenis berkas untuk dialog simpan, mis. `Gambar PNG`. */
export function labelJenisGambar(ekstensi: string): string {
  const nama: Record<string, string> = {
    png: 'PNG',
    jpg: 'JPEG',
    jpeg: 'JPEG',
    gif: 'GIF',
    webp: 'WebP',
    bmp: 'BMP',
    svg: 'SVG',
    avif: 'AVIF',
    ico: 'ICO'
  }
  return `Gambar ${nama[ekstensi] ?? ekstensi.toUpperCase()}`
}
