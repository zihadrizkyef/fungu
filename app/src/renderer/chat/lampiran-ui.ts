/**
 * Lampiran pesan di sisi renderer (T-103): membaca berkas dari clipboard/tombol/seret,
 * membuat thumbnail kecil, dan mengubahnya jadi bentuk yang dikirim ke main.
 */
import {
  BATAS_JUMLAH_LAMPIRAN,
  BATAS_LAMPIRAN_BYTES,
  gambarKeModel,
  ukuranDariBase64,
  type LampiranMasuk,
  type LampiranMeta
} from '@shared/lampiran'
import { urlDariJalur, type GambarJawaban } from './galeri-gambar'
import { jenisPratinjau } from './pratinjau-lampiran'
import type { LampiranTampil } from './pesan'

/** Satu lampiran yang sedang menunggu dikirim, di memori renderer. */
export interface LampiranUi {
  /** Kunci lokal untuk React (bukan id database). */
  id: string
  nama: string
  mime: string
  ukuran: number
  /** Isi base64 tanpa awalan `data:`. */
  data: string
  /** Data URL thumbnail (hanya gambar); `null` kalau tidak bisa dibuat. */
  thumb: string | null
  /** Keterangan tambahan di bawah nama chip, mis. "64 baris · 8.412 karakter" (A24). */
  catatan?: string
}

/** Ukuran berkas yang enak dibaca: `12 KB`, `1,4 MB`. */
export function labelUkuran(ukuran: number): string {
  if (ukuran < 1024) return `${ukuran} B`
  if (ukuran < 1024 * 1024) return `${Math.round(ukuran / 1024)} KB`
  return `${(ukuran / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`
}

/**
 * Boleh menambah lampiran sebanyak ini? Mengembalikan pesan galat untuk user, atau `null`
 * kalau aman. Diperiksa sebelum berkas dibaca supaya tidak menunggu sia-sia.
 */
export function tolakLampiran(jumlahSekarang: number, ukuranBaru: number): string | null {
  if (jumlahSekarang >= BATAS_JUMLAH_LAMPIRAN) {
    return `Paling banyak ${BATAS_JUMLAH_LAMPIRAN} lampiran per pesan.`
  }
  if (ukuranBaru > BATAS_LAMPIRAN_BYTES) {
    return `Berkasnya ${labelUkuran(ukuranBaru)}, batasnya ${labelUkuran(BATAS_LAMPIRAN_BYTES)}.`
  }
  return null
}

/** Lampiran yang dikirim ke main: isi base64 + thumbnail, tanpa kunci lokal. */
export function lampiranMasuk(daftar: readonly LampiranUi[]): LampiranMasuk[] {
  return daftar.map((l) => ({ nama: l.nama, mime: l.mime, data: l.data, thumb: l.thumb }))
}

/** Keterangan lampiran untuk balon sementara sebelum main menyimpannya. */
export function metaLampiran(daftar: readonly LampiranUi[]): LampiranMeta[] {
  return daftar.map((l) => ({
    nama: l.nama,
    mime: l.mime,
    ukuran: l.ukuran,
    jalur: null,
    gambar: gambarKeModel(l.mime),
    thumb: l.thumb
  }))
}

/** Lampiran dari antrean (bentuk kirim) kembali jadi lampiran UI untuk dikirim. */
export function keLampiranUi(daftar: readonly LampiranMasuk[]): LampiranUi[] {
  return daftar.map((l, i) => ({
    id: `antre-${i}-${l.nama}`,
    nama: l.nama,
    mime: l.mime,
    ukuran: ukuranDariBase64(l.data),
    data: l.data,
    thumb: l.thumb ?? null
  }))
}

/** Gambar yang bisa tampil sebagai thumbnail di balon pesan. */
export function pratinjauLampiran(l: {
  mime: string
  thumb: string | null
  gambar: boolean
}): boolean {
  return l.gambar && l.thumb !== null
}

/** Jenis MIME yang dipakai bila berkas dari clipboard tidak menyebutkannya. */
export function mimeBerkas(berkas: File): string {
  if (berkas.type !== '') return berkas.type
  return gambarKeModel(berkas.type) ? 'image/png' : 'application/octet-stream'
}

/** Isi berkas sebagai base64 tanpa awalan data URL. */
function bacaBase64(berkas: Blob): Promise<string> {
  return new Promise((selesai, gagal) => {
    const pembaca = new FileReader()
    pembaca.onload = () => {
      const hasil = String(pembaca.result ?? '')
      const koma = hasil.indexOf(',')
      selesai(koma === -1 ? '' : hasil.slice(koma + 1))
    }
    pembaca.onerror = () => gagal(pembaca.error ?? new Error('Berkas tidak bisa dibaca.'))
    pembaca.readAsDataURL(berkas)
  })
}

/** Thumbnail sisi terpanjang 320 px; `null` kalau gambarnya tidak bisa diurai. */
async function buatThumb(berkas: Blob): Promise<string | null> {
  try {
    const gambar = await createImageBitmap(berkas)
    const skala = Math.min(1, 320 / Math.max(gambar.width, gambar.height))
    const lebar = Math.max(1, Math.round(gambar.width * skala))
    const tinggi = Math.max(1, Math.round(gambar.height * skala))
    const kanvas = document.createElement('canvas')
    kanvas.width = lebar
    kanvas.height = tinggi
    const kuas = kanvas.getContext('2d')
    if (!kuas) return null
    kuas.drawImage(gambar, 0, 0, lebar, tinggi)
    gambar.close()
    return kanvas.toDataURL('image/jpeg', 0.72)
  } catch {
    return null
  }
}

/**
 * Baca satu berkas jadi lampiran siap kirim. Thumbnail hanya dibuat untuk gambar; berkas lain
 * cukup tampil sebagai chip nama.
 */
export async function bacaBerkasJadiLampiran(
  berkas: File,
  id: string = `l${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
): Promise<LampiranUi> {
  const mime = mimeBerkas(berkas)
  const gambar = gambarKeModel(mime)
  const data = await bacaBase64(berkas)
  return {
    id,
    nama: berkas.name === '' ? (gambar ? 'tempel.png' : 'lampiran') : berkas.name,
    mime,
    ukuran: berkas.size,
    data,
    thumb: gambar ? await buatThumb(berkas) : null
  }
}

/** Gambar dari clipboard saat Ctrl+V (papan klip hanya memberi blob, nama kosong). */
export function berkasDariPapanKlip(papan: DataTransfer): File[] {
  const hasil: File[] = []
  for (const butir of Array.from(papan.items)) {
    if (butir.kind !== 'file') continue
    const berkas = butir.getAsFile()
    if (berkas === null) continue
    // Sebagian sumber menempelkan gambar tanpa jenis MIME: pakai jenis dari butir clipboard.
    hasil.push(
      berkas.type === '' && butir.type.startsWith('image/')
        ? new File([berkas], 'tempel.png', { type: butir.type })
        : berkas
    )
  }
  return hasil
}

/* ------------------------------------------------------------------------- *
 * Pratinjau gambar lampiran (T-118)
 * ------------------------------------------------------------------------- */

/**
 * `GambarJawaban` untuk lampiran yang **belum dikirim**. Isi penuhnya masih ada di memori
 * renderer, jadi yang dipakai data URL asli — bukan thumbnail 320 px yang pecah saat diperbesar.
 * `null` kalau lampirannya bukan gambar yang bisa dilihat model.
 */
export function gambarPratinjauLampiran(l: LampiranUi): GambarJawaban | null {
  if (!gambarKeModel(l.mime) || l.data === '') return null
  const url = `data:${l.mime};base64,${l.data}`
  return { sumber: url, tampil: url, jenis: 'data', alt: l.nama, judul: l.nama, alasan: null }
}

/**
 * `GambarJawaban` untuk lampiran yang **sudah terkirim**. Berkas aslinya ada di folder data
 * Fungu (`jalur`), jadi pratinjau memakai berkas itu; kalau penyimpanan gagal, thumbnail
 * (kalau ada) jadi pilihan terakhir supaya gambarnya tetap bisa dilihat.
 */
export function gambarPratinjauTersimpan(l: LampiranTampil): GambarJawaban | null {
  if (!l.gambar) return null
  const dasar = { alt: l.nama, judul: l.nama, alasan: null }
  if (l.jalur !== null && l.jalur.trim() !== '') {
    const url = urlDariJalur(l.jalur)
    return { ...dasar, sumber: l.jalur, tampil: url, jenis: 'berkas' }
  }
  if (l.thumb !== null) {
    return { ...dasar, sumber: l.thumb, tampil: l.thumb, jenis: 'data' }
  }
  return null
}

/**
 * Lampiran **terkirim** ini bisa dipratinjau (T-162)? Syaratnya: berkasnya masih ada di
 * folder data Fungu (`jalur`), dan jenisnya didukung pratinjau komposer (PDF, video, teks).
 * Lampiran gambar punya jalurnya sendiri (T-081), jadi tidak lewat sini.
 */
export function bisaPratinjauTersimpan(l: {
  mime: string
  nama: string
  jalur: string | null
}): boolean {
  if (l.jalur === null || l.jalur.trim() === '') return false
  const jenis = jenisPratinjau(l.mime, l.nama)
  return jenis === 'pdf' || jenis === 'video' || jenis === 'teks'
}

/**
 * Daftar gambar yang bisa dibuka di pratinjau, urut seperti di layar. `awal` = indeks gambar
 * yang diklik di dalam `daftar`; `-1` kalau tidak ada yang cocok.
 */
export function daftarPratinjau<T>(
  daftar: readonly T[],
  gambarDari: (butir: T) => GambarJawaban | null,
  diklik: number
): { daftar: GambarJawaban[]; awal: number } {
  const hasil: GambarJawaban[] = []
  let awal = -1
  daftar.forEach((butir, i) => {
    const g = gambarDari(butir)
    if (g === null) return
    if (i === diklik) awal = hasil.length
    hasil.push(g)
  })
  return { daftar: hasil, awal: Math.max(0, awal) }
}
