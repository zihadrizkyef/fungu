/**
 * Pratinjau lampiran non-gambar (T-129, GAP-FITUR A23) dan ambang "teks tempelan" (A24).
 *
 * Murni: hanya memutuskan **jenis** pratinjau dari jenis berkas, membaca isi teks dari base64,
 * dan menghitung apakah tempelan sudah terlalu panjang untuk kotak tulis. Tidak menyentuh
 * React, IPC, atau memori berkas.
 */
import { gambarKeModel, terlihatTeks, ukuranDariBase64 } from '@shared/lampiran'

/** Cara sebuah lampiran dipratinjau di dalam panel chat. */
export type JenisPratinjau = 'gambar' | 'pdf' | 'video' | 'teks' | 'lain'

/** Isi teks yang lebih besar dari ini tidak ditampilkan (cukup pesannya saja). */
export const BATAS_PRATINJAU_TEKS = 1024 * 1024

/** Ambang teks tempelan: lebih dari 1.200 karakter… */
export const AMBANG_TEMPEL_KARAKTER = 1200
/** …atau lebih dari 30 baris. Yang kena lebih dulu, itu yang dipakai. */
export const AMBANG_TEMPEL_BARIS = 30

/** Nama berkas bawaan untuk teks yang ditempel panjang (A24). */
export const NAMA_TEMPELAN = 'Teks tempelan.txt'

/** Jenis MIME untuk tempelan teks. */
export const MIME_TEMPELAN = 'text/plain'

/** Ekstensi yang jelas-jelas teks biasa (selain MIME `text/*`). */
const EKSTENSI_TEKS = new Set([
  'txt',
  'text',
  'log',
  'md',
  'markdown',
  'json',
  'jsonc',
  'json5',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'css',
  'scss',
  'html',
  'htm',
  'xml',
  'svg',
  'yml',
  'yaml',
  'toml',
  'ini',
  'cfg',
  'conf',
  'properties',
  'env',
  'csv',
  'tsv',
  'sql',
  'sh',
  'bash',
  'zsh',
  'ps1',
  'bat',
  'cmd',
  'py',
  'rb',
  'go',
  'rs',
  'java',
  'kt',
  'c',
  'h',
  'cpp',
  'hpp',
  'cs',
  'php',
  'vue',
  'svelte',
  'diff',
  'patch',
  'srt',
  'vtt',
  'lock',
  'gradle',
  'gitignore'
])

/** Tipe MIME `application/*` yang sebenarnya teks. */
const MIME_TEKS = new Set([
  'application/json',
  'application/ld+json',
  'application/xml',
  'application/xhtml+xml',
  'application/javascript',
  'application/x-javascript',
  'application/ecmascript',
  'application/x-sh',
  'application/x-httpd-php',
  'application/x-yaml',
  'application/yaml',
  'application/toml',
  'application/sql',
  'application/graphql',
  'application/x-ndjson'
])

/** Ekstensi video yang bisa diputar Chromium (Electron). */
const EKSTENSI_VIDEO = new Set(['mp4', 'm4v', 'mov', 'webm', 'ogv', 'ogg'])

/** Ekstensi nama berkas dalam huruf kecil; `''` kalau tidak ada. */
export function ekstensiDari(nama: string): string {
  const bersih = nama.trim().replace(/\\/g, '/')
  const dasar = bersih.slice(bersih.lastIndexOf('/') + 1)
  const titik = dasar.lastIndexOf('.')
  if (titik <= 0 || titik === dasar.length - 1) return ''
  return dasar.slice(titik + 1).toLowerCase()
}

/**
 * Jenis pratinjau satu lampiran. MIME didahulukan; ekstensi dipakai sebagai cadangan karena
 * beberapa sumber memberi `application/octet-stream` untuk berkas yang jelas PDF atau video.
 */
export function jenisPratinjau(mime: string, nama = ''): JenisPratinjau {
  const bersih = mime.trim().toLowerCase()
  const ext = ekstensiDari(nama)
  if (gambarKeModel(bersih)) return 'gambar'
  if (bersih === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (bersih.startsWith('video/') || EKSTENSI_VIDEO.has(ext)) return 'video'
  if (bersih.startsWith('text/') || MIME_TEKS.has(bersih) || EKSTENSI_TEKS.has(ext)) return 'teks'
  if (bersih === 'image/svg+xml') return 'teks'
  return 'lain'
}

/**
 * Label pendek di kotak kiri chip lampiran: `PDF`, `MP4`, `TXT`. Diambil dari ekstensi supaya
 * sebutannya sama dengan yang dilihat user di Explorer; tanpa ekstensi, dari jenis MIME.
 */
export function labelJenisBerkas(mime: string, nama = ''): string {
  const ext = ekstensiDari(nama)
  if (ext !== '') return ext.toUpperCase().slice(0, 4)
  const bersih = mime.trim().toLowerCase()
  if (bersih === 'application/pdf') return 'PDF'
  if (bersih.startsWith('video/')) return 'VIDEO'
  if (bersih.startsWith('text/')) return 'TXT'
  if (bersih.startsWith('image/')) return 'IMG'
  return 'FILE'
}

/** Base64 → byte. Isi yang rusak dianggap kosong, bukan melempar. */
export function byteDariBase64(data: string): Uint8Array {
  const bersih = data.replace(/\s+/g, '')
  if (bersih === '') return new Uint8Array(0)
  try {
    const mentah = atob(bersih)
    const hasil = new Uint8Array(mentah.length)
    for (let i = 0; i < mentah.length; i++) hasil[i] = mentah.charCodeAt(i)
    return hasil
  } catch {
    return new Uint8Array(0)
  }
}

/** Hasil membaca isi lampiran sebagai teks. */
export type HasilTeksLampiran =
  | { keadaan: 'teks'; teks: string }
  /** Ada byte nol atau bukan UTF-8 sah: berkas biner. */
  | { keadaan: 'biner' }
  /** Lebih besar dari batas; isinya tidak dibaca. */
  | { keadaan: 'kebesaran'; ukuran: number }
  | { keadaan: 'kosong' }

/**
 * Isi lampiran sebagai teks untuk ditampilkan apa adanya (monospace, tanpa sunting).
 * Berkas biner dikenali dari byte nol dan UTF-8 yang tidak sah — supaya chip PDF/EXE tidak
 * berubah jadi halaman huruf acak.
 */
export function isiTeksLampiran(
  l: { data: string; mime: string; nama?: string },
  maks: number = BATAS_PRATINJAU_TEKS
): HasilTeksLampiran {
  const ukuran = ukuranDariBase64(l.data)
  if (ukuran === 0) return { keadaan: 'kosong' }
  if (ukuran > maks) return { keadaan: 'kebesaran', ukuran }
  const bytes = byteDariBase64(l.data)
  if (bytes.length === 0) return { keadaan: 'kosong' }
  if (!terlihatTeks(bytes)) return { keadaan: 'biner' }
  return { keadaan: 'teks', teks: new TextDecoder('utf-8').decode(bytes) }
}

/** Jumlah baris teks; baris terakhir tanpa penutup tetap dihitung. */
export function jumlahBaris(teks: string): number {
  const isi = teks.replace(/\r\n?/g, '\n').replace(/\s+$/, '')
  return isi === '' ? 0 : isi.split('\n').length
}

/**
 * Tempelan ini panjang? Lebih dari 1.200 karakter **atau** lebih dari 30 baris. Teks pendek
 * tetap masuk kotak tulis seperti biasa; yang panjang jadi lampiran "Teks tempelan" (A24).
 */
export function kenaTeksTempelan(teks: string): boolean {
  const isi = teks.replace(/\r\n?/g, '\n').replace(/\s+$/, '')
  if (isi.trim() === '') return false
  return isi.length > AMBANG_TEMPEL_KARAKTER || jumlahBaris(isi) > AMBANG_TEMPEL_BARIS
}

/** Baris kedua chip teks tempelan: `64 baris · 8.412 karakter · dari papan klip`. */
export function catatanTempelan(teks: string): string {
  const baris = jumlahBaris(teks)
  const karakter = teks.replace(/\r\n?/g, '\n').replace(/\s+$/, '').length
  return `${baris} baris · ${karakter.toLocaleString('id-ID')} karakter · dari papan klip`
}
