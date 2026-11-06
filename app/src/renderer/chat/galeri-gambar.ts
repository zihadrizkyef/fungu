/**
 * Gambar di jawaban agent (T-081): pengelompokan gambar berurutan jadi satu galeri,
 * batas zoom pratinjau, nama berkas unduhan, dan pengenalan sumber gambar.
 * Semua fungsi murni: tanpa React, DOM, atau `node:path`.
 *
 * Sumber gambar dibaca dari AST `hast` yang sudah diberikan `react-markdown` lewat prop
 * `node` (pola sama dengan `tabel-rapi.ts`) — bukan hasil mem-parse ulang teks markdown.
 */
import type { Element } from 'hast'
import { bacaTautanBerkas, diDalamFolderChat, gabungJalur } from '@shared/berkas'
import {
  bacaDataUrlGambar,
  ekstensiDariMime,
  ekstensiGambarDariJalur,
  jalurDariUrlFile
} from '@shared/gambar'

/** Asal gambar, menentukan apakah boleh ditampilkan dan bagaimana ia diunduh. */
export type JenisSumberGambar =
  /** `data:image/…;base64,…` — ikut di dalam teks jawaban. */
  | 'data'
  /** Berkas di disk, di dalam folder kerja chat (CSP `img-src` mengizinkannya). */
  | 'berkas'
  /** `http(s)://…` — diblokir CSP, jadi tidak pernah tampil (K-37). */
  | 'jaringan'
  /** Skema lain (`blob:`, `javascript:`, `ftp:`) atau teks yang bukan gambar. */
  | 'lain'

/** Satu gambar di jawaban agent, sudah diputuskan boleh tampil atau tidak. */
export interface GambarJawaban {
  /** `src` mentah dari markdown; inilah yang dikirim ke main saat diunduh. */
  sumber: string
  /** URL yang dipakai di `<img>`; `null` = tidak bisa dimuat, tampilkan kotak alasannya. */
  tampil: string | null
  jenis: JenisSumberGambar
  /** Teks alternatif dari markdown (dipakai sebagai keterangan). */
  alt: string
  /** Judul (`![a](x "judul")`), kalau ada. */
  judul: string | null
  /** Kenapa gambarnya tidak tampil; `null` kalau seharusnya bisa dimuat. */
  alasan: string | null
}

/** Alasan gambar jarak jauh tidak tampil; sengaja menyebut jalan keluarnya. */
export const ALASAN_JARINGAN =
  'Gambar dari internet tidak ditampilkan: Fungu hanya memuat gambar yang ikut di jawaban atau berkas di folder kerja chat.'

/** Alasan `file:`/path di luar folder kerja ditolak. */
export const ALASAN_DI_LUAR_FOLDER =
  'Gambar ini ada di luar folder kerja chat, jadi tidak ditampilkan.'

/** Alasan gambar lokal tanpa folder kerja. */
export const ALASAN_TANPA_FOLDER =
  'Chat ini belum punya folder kerja, jadi gambar lokal tidak bisa ditampilkan.'

/** Alasan teks yang bukan gambar sama sekali. */
export const ALASAN_BUKAN_GAMBAR = 'Sumber gambar ini tidak dikenal, jadi tidak ditampilkan.'

const SKEMA = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const DRIVE = /^[a-zA-Z]:[\\/]/

/** Huruf yang harus di-encode supaya path Windows tetap sah jadi URL `file:`. */
function encodeJalur(jalur: string): string {
  return jalur.replace(/%/g, '%25').replace(/#/g, '%23').replace(/\?/g, '%3F').replace(/ /g, '%20')
}

/** Path absolut → URL `file://` yang bisa dipakai `<img>` di halaman `file://`. */
export function urlDariJalur(jalur: string): string {
  const seragam = jalur.trim().replace(/\\/g, '/')
  if (DRIVE.test(seragam)) return `file:///${encodeJalur(seragam)}`
  if (seragam.startsWith('/')) return `file://${encodeJalur(seragam)}`
  return `file:///${encodeJalur(seragam)}`
}

/** Gambar di dalam folder kerja chat boleh tampil; selain itu ditolak dengan alasannya. */
function sumberLokal(jalur: string, folderKerja: string | null | undefined): GambarJawaban {
  const bersih = jalur.trim()
  const dasar: GambarJawaban = {
    sumber: bersih,
    tampil: null,
    jenis: 'berkas',
    alt: '',
    judul: null,
    alasan: null
  }
  if (bersih === '') return { ...dasar, alasan: ALASAN_BUKAN_GAMBAR }
  if (!folderKerja) return { ...dasar, alasan: ALASAN_TANPA_FOLDER }
  if (!diDalamFolderChat(folderKerja, bersih)) return { ...dasar, alasan: ALASAN_DI_LUAR_FOLDER }
  const mutlak = DRIVE.test(bersih) || bersih.startsWith('/') || bersih.startsWith('\\')
  const lengkap = mutlak ? bersih : gabungJalur(folderKerja, bersih)
  return { ...dasar, tampil: urlDariJalur(lengkap) }
}

/**
 * Tentukan apakah satu `src` gambar boleh ditampilkan, dan URL apa yang dipakai.
 * `folderKerja` = folder kerja efektif chat; tanpa itu, gambar lokal tidak bisa dipastikan
 * berada di tempat yang aman, jadi ditolak (main memeriksa ulang saat unduh).
 */
export function bacaSumberGambar(
  sumber: string,
  folderKerja: string | null | undefined
): GambarJawaban {
  const isi = sumber.trim()
  const kosong: GambarJawaban = {
    sumber: isi,
    tampil: null,
    jenis: 'lain',
    alt: '',
    judul: null,
    alasan: ALASAN_BUKAN_GAMBAR
  }
  if (isi === '') return kosong

  if (/^data:/i.test(isi)) {
    const data = bacaDataUrlGambar(isi)
    if (data === null) return kosong
    return { ...kosong, jenis: 'data', tampil: isi, alasan: null }
  }
  if (/^(?:https?|wss?):/i.test(isi) || isi.startsWith('//')) {
    return { ...kosong, jenis: 'jaringan', alasan: ALASAN_JARINGAN }
  }
  if (/^file:/i.test(isi)) {
    const jalur = jalurDariUrlFile(isi)
    return { ...sumberLokal(jalur, folderKerja), alt: '', judul: null }
  }
  // Skema lain (blob:, ftp:, javascript:, …) tidak pernah dimuat.
  if (SKEMA.test(isi) && !DRIVE.test(isi)) return kosong
  return { ...sumberLokal(isi, folderKerja), alt: '', judul: null }
}

/** Properti teks dari simpul `hast` (string atau angka → teks). */
function propertiTeks(nilai: unknown): string {
  if (typeof nilai === 'string') return nilai
  if (typeof nilai === 'number') return String(nilai)
  return ''
}

/**
 * Bangun satu gambar dari `src` mentah + teks alt/judul (dari markdown).
 * `null` kalau `src` kosong.
 */
export function gambarDariSumber(
  sumber: string,
  alt: string,
  judul: string,
  folderKerja: string | null | undefined
): GambarJawaban | null {
  const isi = sumber.trim()
  if (isi === '') return null
  const dasar = bacaSumberGambar(isi, folderKerja)
  const teksAlt = alt.trim()
  const teksJudul = judul.trim()
  return { ...dasar, alt: teksAlt, judul: teksJudul === '' ? null : teksJudul }
}

/**
 * Baca satu simpul `img` (hast) jadi gambar yang siap digambar.
 * `null` kalau simpulnya tidak punya `src` sama sekali.
 */
export function gambarDariNode(
  img: Element,
  folderKerja: string | null | undefined
): GambarJawaban | null {
  return gambarDariSumber(
    propertiTeks(img.properties?.['src']),
    propertiTeks(img.properties?.['alt']),
    propertiTeks(img.properties?.['title']),
    folderKerja
  )
}

/**
 * Kalau paragraf ini isinya **hanya gambar** (boleh dipisah spasi atau `<br>`),
 * kembalikan gambarnya; selain itu `null` dan paragraf dirender seperti biasa.
 * Paragraf yang bercampur teks tidak dijadikan galeri supaya kalimatnya tidak hilang.
 */
export function gambarDalamBlok(
  node: Element,
  folderKerja: string | null | undefined
): GambarJawaban[] | null {
  const gambar: GambarJawaban[] = []
  for (const n of node.children) {
    if (n.type === 'text') {
      if (n.value.trim() !== '') return null
      continue
    }
    if (n.type !== 'element') continue
    if (n.tagName === 'br') continue
    if (n.tagName !== 'img') return null
    const g = gambarDariNode(n, folderKerja)
    if (g === null) return null
    gambar.push(g)
  }
  return gambar.length === 0 ? null : gambar
}

/** Baris yang isinya hanya gambar (boleh beberapa), menjorok paling banyak 3 spasi. */
const BARIS_GAMBAR = /^ {0,3}(?:!\[[^\]]*\]\([^()\s]*?(?:\s+"[^"]*")?\s*\)\s*)+$/

/** Baris pagar blok kode (``` atau ~~~). */
const PAGAR = /^\s{0,3}(`{3,}|~{3,})/

/**
 * Rapatkan baris gambar yang dipisah baris kosong menjadi satu paragraf, supaya
 * `![a](x)` + baris kosong + `![b](y)` jadi **satu galeri**, bukan dua gambar terpisah.
 * Isi blok kode tidak disentuh; baris lain tidak diubah.
 */
export function rapatkanGambarBerurutan(teks: string): string {
  if (!teks.includes('![')) return teks
  const masukan = teks.split('\n')
  const hasil: string[] = []
  /** Pagar blok kode yang sedang terbuka, mis. "```"; `null` = di luar kode. */
  let pagar: string | null = null

  for (let i = 0; i < masukan.length; i++) {
    const baris = masukan[i]!
    const buka = PAGAR.exec(baris)
    if (pagar !== null) {
      const tutup = buka !== null && buka[1]![0] === pagar[0] && buka[1]!.length >= pagar.length
      if (tutup) pagar = null
      hasil.push(baris)
      continue
    }
    if (buka !== null) {
      pagar = buka[1]!
      hasil.push(baris)
      continue
    }
    if (baris.trim() === '') {
      const sebelum = hasil[hasil.length - 1]
      let j = i + 1
      while (j < masukan.length && masukan[j]!.trim() === '') j++
      const sesudah = masukan[j]
      if (
        sebelum !== undefined &&
        sesudah !== undefined &&
        BARIS_GAMBAR.test(sebelum) &&
        BARIS_GAMBAR.test(sesudah)
      ) {
        // Buang baris kosong: kedua baris gambar jadi satu paragraf → satu galeri.
        continue
      }
    }
    hasil.push(baris)
  }
  return hasil.join('\n')
}

/* ------------------------------------------------------------------------- *
 * Pratinjau: batas zoom, pindah gambar, nama berkas unduhan
 * ------------------------------------------------------------------------- */

/** Zoom terkecil = pas layar (1 = 100%): gambar utuh selalu muat di panel. */
export const ZOOM_MIN = 1

/** Zoom terbesar; lebih dari ini pikselnya sudah pecah dan geser jadi tak terkendali. */
export const ZOOM_MAKS = 8

/** Satu langkah tombol − / + atau satu roda mouse. */
export const LANGKAH_ZOOM = 1.25

/** Gulir sekecil ini belum dianggap satu langkah zoom (trackpad mengirim delta kecil). */
export const AMBANG_RODA = 40

/** Bulatkan zoom ke kelipatan kecil supaya angkanya rapi (`125%`, bukan `124.999%`). */
function bundarZoom(nilai: number): number {
  return Math.round(nilai * 100) / 100
}

/** Jaga zoom tetap di antara 1 dan 8; nilai aneh (NaN) kembali ke 1. */
export function batasiZoom(nilai: number): number {
  if (!Number.isFinite(nilai)) return ZOOM_MIN
  return bundarZoom(Math.min(ZOOM_MAKS, Math.max(ZOOM_MIN, nilai)))
}

/** Zoom setelah tombol −/`+` (atau roda mouse) ditekan. */
export function zoomBerikut(kini: number, arah: 1 | -1): number {
  const dasar = batasiZoom(kini)
  return batasiZoom(arah > 0 ? dasar * LANGKAH_ZOOM : dasar / LANGKAH_ZOOM)
}

/** Zoom dari roda mouse: gulir ke atas (`deltaY < 0`) memperbesar. */
export function zoomDariRoda(kini: number, deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return batasiZoom(kini)
  return zoomBerikut(kini, deltaY < 0 ? 1 : -1)
}

/** Angka zoom untuk ditampilkan, mis. `125%`. */
export function persenZoom(nilai: number): string {
  return `${Math.round(batasiZoom(nilai) * 100)}%`
}

/** Indeks gambar berikutnya/sebelumnya di galeri; memutar di kedua ujungnya. */
export function indeksBerikut(kini: number, jumlah: number, arah: 1 | -1): number {
  if (jumlah <= 0) return 0
  const dasar = Math.min(jumlah - 1, Math.max(0, Math.trunc(kini)))
  return (dasar + (arah > 0 ? 1 : -1) + jumlah) % jumlah
}

/** Label galeri di kepala wadahnya, mis. `Galeri · 3 gambar`. */
export function labelGaleri(jumlah: number): string {
  return jumlah === 1 ? 'Galeri · 1 gambar' : `Galeri · ${jumlah} gambar`
}

/** Ekstensi berkas unduhan: dari data URL, lalu dari path, terakhir `png`. */
function ekstensiGambar(gambar: GambarJawaban): string {
  const data = bacaDataUrlGambar(gambar.sumber)
  if (data !== null) return ekstensiDariMime(data.mime) ?? 'png'
  const jalur = /^file:/i.test(gambar.sumber) ? jalurDariUrlFile(gambar.sumber) : gambar.sumber
  return ekstensiGambarDariJalur(jalur) ?? 'png'
}

/**
 * Nama berkas usulan saat mengunduh, mis. `fungu-gambar-20261106-1432.png`
 * (`-2` ditambahkan kalau galerinya berisi lebih dari satu gambar).
 */
export function namaBerkasGambar(gambar: GambarJawaban, saat: Date, nomor = 1): string {
  const dua = (n: number): string => String(n).padStart(2, '0')
  const tanggal = `${saat.getFullYear()}${dua(saat.getMonth() + 1)}${dua(saat.getDate())}`
  const jam = `${dua(saat.getHours())}${dua(saat.getMinutes())}`
  const urut = nomor > 1 ? `-${nomor}` : ''
  return `fungu-gambar-${tanggal}-${jam}${urut}.${ekstensiGambar(gambar)}`
}

/** Keterangan satu gambar untuk tooltip/tombol: alt (atau judul) yang dirapatkan. */
export function keteranganGambar(gambar: GambarJawaban): string {
  const teks = gambar.alt !== '' ? gambar.alt : (gambar.judul ?? '')
  return teks.replace(/\s+/g, ' ').trim()
}

/**
 * Pembersih URL untuk `react-markdown`. Bawaannya membuang `data:` dan `file:`, padahal
 * itulah dua sumber gambar yang boleh tampil (K-37). Hanya untuk `src` pada `<img>`:
 * `bacaSumberGambar` tetap memutuskan boleh-tidaknya, dan CSP `img-src` jadi pagar
 * terakhir. Tautan `href` dan atribut lain tetap lewat pembersih bawaan.
 */
export function bersihkanUrlJawaban(
  url: string,
  key: string,
  tag: string | undefined,
  bawaan: (url: string) => string
): string {
  if (key === 'src' && tag === 'img') {
    if (bacaDataUrlGambar(url) !== null) return url
    if (/^file:\/\//i.test(url)) return url
  }
  return bawaan(url)
}

/** Paling banyak thumbnail dari path di satu paragraf. */
export const BATAS_GAMBAR_JALUR = 6

/** Teks polos sebuah simpul hast (gabungan semua teks di bawahnya). */
function teksSimpul(n: Element): string {
  let s = ''
  for (const c of n.children) {
    if (c.type === 'text') s += c.value
    else if (c.type === 'element') s += teksSimpul(c)
  }
  return s
}

/** Nama berkas terakhir dari sebuah path (pemisah `/` atau `\`). */
export function namaDariJalur(jalur: string): string {
  const bagian = jalur.split(/[\\/]/)
  return bagian[bagian.length - 1] ?? jalur
}

/**
 * Path gambar yang disebut di paragraf lewat tautan atau kode sebaris (yang sama dengan
 * chip berkas T-082) dan **ada di dalam folder kerja chat** → daftar gambar kandidat.
 * Hanya kandidat: berkasnya belum tentu ada, jadi UI memeriksanya dulu (`GaleriJalur`)
 * dan membuang yang gagal dimuat tanpa suara. Path di luar folder kerja dilewati, bukan
 * ditandai galat, karena teks jawabannya sendiri memang tidak meminta gambar.
 */
export function gambarDariJalurDalamBlok(
  node: Element,
  folderKerja: string | null | undefined
): GambarJawaban[] {
  if (!folderKerja) return []
  const hasil: GambarJawaban[] = []
  const lihat = (n: Element): void => {
    for (const c of n.children) {
      if (c.type !== 'element') continue
      if (c.tagName === 'img' || c.tagName === 'pre') continue
      let calon: string | null = null
      if (c.tagName === 'code') {
        calon = bacaTautanBerkas(teksSimpul(c), { ketat: true })?.path ?? null
      } else if (c.tagName === 'a') {
        calon = bacaTautanBerkas(propertiTeks(c.properties?.['href']))?.path ?? null
      }
      if (calon !== null && ekstensiGambarDariJalur(calon) !== null) {
        const g = gambarDariSumber(calon, namaDariJalur(calon), '', folderKerja)
        const dobel = hasil.some((h) => h.sumber.toLowerCase() === calon.toLowerCase())
        if (g !== null && g.tampil !== null && !dobel) hasil.push(g)
        if (hasil.length >= BATAS_GAMBAR_JALUR) return
        continue
      }
      lihat(c)
      if (hasil.length >= BATAS_GAMBAR_JALUR) return
    }
  }
  lihat(node)
  return hasil
}

/** Path gambar lengkap (drive Windows atau `/…`)? Relatif tidak pernah dianggap di luar folder. */
function jalurLengkap(jalur: string): boolean {
  return DRIVE.test(jalur) || jalur.startsWith('/') || jalur.startsWith('\\')
}

/**
 * Path gambar lengkap yang disebut di paragraf (tautan atau kode sebaris) tetapi berada
 * **di luar** folder kerja chat, mis. scratchpad agent (T-087). Hanya kandidat: UI memeriksa
 * dulu apakah berkasnya ada, lalu menawarkan kartu "Izinkan" (bukan menampilkannya langsung).
 */
export function jalurGambarDiLuarFolder(
  node: Element,
  folderKerja: string | null | undefined
): string[] {
  const hasil: string[] = []
  const lihat = (n: Element): void => {
    for (const c of n.children) {
      if (c.type !== 'element') continue
      if (c.tagName === 'img' || c.tagName === 'pre') continue
      let calon: string | null = null
      if (c.tagName === 'code') {
        calon = bacaTautanBerkas(teksSimpul(c), { ketat: true })?.path ?? null
      } else if (c.tagName === 'a') {
        calon = bacaTautanBerkas(propertiTeks(c.properties?.['href']))?.path ?? null
      }
      if (calon !== null) {
        const luar =
          ekstensiGambarDariJalur(calon) !== null &&
          jalurLengkap(calon) &&
          (!folderKerja || !diDalamFolderChat(folderKerja, calon))
        const dobel = hasil.some((h) => h.toLowerCase() === calon.toLowerCase())
        if (luar && !dobel) hasil.push(calon)
        if (hasil.length >= BATAS_GAMBAR_JALUR) return
        continue
      }
      lihat(c)
      if (hasil.length >= BATAS_GAMBAR_JALUR) return
    }
  }
  lihat(node)
  return hasil
}

/** Gambar di luar folder kerja yang sudah diizinkan user lewat kartu (T-087). */
export function gambarLuarDiizinkan(jalur: string): GambarJawaban {
  return {
    sumber: jalur,
    tampil: urlDariJalur(jalur),
    jenis: 'berkas',
    alt: namaDariJalur(jalur),
    judul: null,
    alasan: null
  }
}

/** Folder tempat sebuah path berada (untuk keterangan kartu). */
export function folderDariJalur(jalur: string): string {
  const i = Math.max(jalur.lastIndexOf('/'), jalur.lastIndexOf('\\'))
  return i <= 0 ? '' : jalur.slice(0, i)
}
