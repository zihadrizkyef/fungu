/**
 * Banner galat & proses terputus (T-136, GAP-FITUR B23–B24).
 *
 * Murni: mengubah isi event `error` yang tersimpan menjadi bentuk yang siap digambar banner,
 * mengklasifikasikan galatnya jadi bahasa manusia, dan memutuskan banner mana yang tampil.
 * Tidak menyentuh React, DOM, atau IPC.
 *
 * Bentuk isi event `error` yang ditulis adapter (main/agent/claude/adapter.ts):
 * - `{ kode, sinyal, stderr }` — proses keluar dengan kode bukan nol TANPA `result` → terputus (B24).
 * - `{ galat }`                — proses bahkan tidak jalan (mis. binary tidak ketemu).
 * - `{ rusak: true, baris }`   — CLI mengirim baris yang bukan JSON.
 * - `{ kontrol_tak_didukung }` — CLI minta jenis kontrol yang belum didukung Fungu.
 * Provider lain bisa menyimpan `{ pesan | message | error }` apa adanya.
 */

/** Bentuk galat yang siap digambar banner. */
export interface BentukGalat {
  /** Pesan utama, satu-dua baris, siap tampil. */
  teks: string
  /** Isi lipatan "Detail" (stderr, baris rusak); null = tidak ada lipatan. */
  detail: string | null
  /** true = proses keluar tanpa `result` (crash/putus), layak tombol ↻ Coba lagi (B24). */
  terputus: boolean
  /** Id event aslinya, untuk menyembunyikan balon galat mentah yang digantikan banner. */
  id: number
}

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Batas teks yang ditampilkan, sama dengan batas penyimpanan di adapter. */
const BATAS_TEKS = 2000

const potong = (s: string): string => (s.length > BATAS_TEKS ? `${s.slice(0, BATAS_TEKS)}…` : s)

/** Kelas galat yang dikenali — menentukan judul banner. */
export type KodeGalat = 'kredensial' | 'kuota' | 'jaringan' | 'perintah' | 'cli' | 'lain'

export interface KlasifikasiGalat {
  kode: KodeGalat
  /** Judul ringkas untuk kepala banner. */
  judul: string
}

/**
 * Klasifikasi galat dari pesannya, dengan kata kunci yang paling sering muncul di CLI Claude
 * dan provider lain. Pencarian tidak peka huruf besar-kecil; yang tidak cocok jatuh ke "lain".
 */
export function klasifikasiGalat(teks: string): KlasifikasiGalat {
  const t = teks.toLowerCase()
  const ada = (...kata: string[]): boolean => kata.some((k) => t.includes(k))
  if (
    ada(
      'invalid api key',
      'api key',
      'unauthorized',
      'unauthorised',
      'authentication',
      'not logged in',
      'please run /login',
      '401',
      'kredensial',
      'token kedaluwarsa',
      'oauth token has expired'
    )
  ) {
    return { kode: 'kredensial', judul: 'Kredensial atau login bermasalah' }
  }
  if (
    ada(
      'rate limit',
      'rate_limit',
      'quota',
      '429',
      'usage limit',
      'billing',
      'credit balance is too low',
      'overloaded',
      '529'
    )
  ) {
    return { kode: 'kuota', judul: 'Kuota atau batas terpakai' }
  }
  if (
    ada(
      'econnreset',
      'econnrefused',
      'etimedout',
      'timeout',
      'timed out',
      'fetch failed',
      'network',
      'socket hang up',
      'enotfound',
      'connection error',
      'tersambung ke server'
    )
  ) {
    return { kode: 'jaringan', judul: 'Jaringan atau sambungan bermasalah' }
  }
  if (
    ada(
      'unrecognized',
      'unknown command',
      'unknown option',
      'invalid command',
      'not a valid',
      'perintah tidak dikenal',
      'missing required option'
    ) ||
    // "error: unknown ..." khas commander.js di CLI apa pun.
    /error: unknown/.test(t)
  ) {
    return { kode: 'perintah', judul: 'Perintah atau opsi tidak dikenal' }
  }
  if (
    ada(
      'cannot find module',
      'enoent',
      'spawn',
      'is not recognized as an internal or external command',
      'command not found',
      'fatal:',
      'panic',
      'segfault'
    )
  ) {
    return { kode: 'cli', judul: 'Galat CLI' }
  }
  return { kode: 'lain', judul: 'Ada kendala' }
}

/**
 * Satu event `error` → bentuk banner. Null bila isinya bukan JSON, bukan objek, atau
 * tidak membawa pesan apa pun yang bisa ditampilkan.
 */
export function bentukGalat(isi: string, id: number): BentukGalat | null {
  let mentah: unknown
  try {
    mentah = JSON.parse(isi)
  } catch {
    // Isi bukan JSON: tampilkan apa adanya, siapa tahu masih berguna.
    const teks = isi.trim()
    return teks === '' ? null : { teks: potong(teks), detail: null, terputus: false, id }
  }
  if (!adalahObjek(mentah)) return null

  // Proses keluar dengan kode bukan nol: ini kasus B24 — terputus tanpa `result`.
  if (mentah.kode !== undefined || mentah.sinyal !== undefined) {
    const stderr = typeof mentah.stderr === 'string' ? mentah.stderr.trim() : ''
    const kode = typeof mentah.kode === 'number' ? mentah.kode : null
    const sinyal = typeof mentah.sinyal === 'string' ? mentah.sinyal : null
    const teks =
      kode !== null
        ? `Proses agent keluar dengan kode ${kode}${sinyal ? ` (sinyal ${sinyal})` : ''}, sebelum jawaban selesai.`
        : `Proses agent keluar${sinyal ? ` (sinyal ${sinyal})` : ''}, sebelum jawaban selesai.`
    return {
      teks,
      // Lipatan berisi stderr apa adanya (yang tersimpan sudah dipotong adapter).
      detail: stderr !== '' ? stderr : null,
      terputus: true,
      id
    }
  }

  if (mentah.rusak === true) {
    const baris = typeof mentah.baris === 'string' ? mentah.baris.trim() : ''
    return {
      teks: 'CLI mengirim data yang tidak bisa dibaca Fungu.',
      detail: baris === '' ? null : potong(baris),
      terputus: false,
      id
    }
  }

  if (typeof mentah.kontrol_tak_didukung === 'string') {
    return {
      teks: `Fungu belum mendukung permintaan kontrol "${mentah.kontrol_tak_didukung}" dari CLI.`,
      detail: null,
      terputus: false,
      id
    }
  }

  const pesan = [mentah.pesan, mentah.message, mentah.galat, mentah.error].find(
    (v) => typeof v === 'string' && v.trim() !== ''
  )
  if (typeof pesan !== 'string') return null
  // Galat spawn (binary tidak ketemu) tidak pernah sempat bekerja: bukan "terputus".
  return { teks: potong(pesan.trim()), detail: null, terputus: false, id }
}

/** Event riwayat minimal yang dibutuhkan pencarian banner. */
export interface EventGalat {
  id: number
  jenis: string
  isi: string
}

/** Hasil pencarian banner: bentuk galatnya + teks penentu judul. */
export interface BannerGalat extends BentukGalat {
  judul: string
}

/**
 * Galat terbaru yang layak jadi banner di ujung aliran: event `error` terakhir, dan hanya
 * kalau sesudahnya tidak ada `result` (giliran ditutup rapi) atau pesan user baru (giliran
 * sudah dijalankan ulang, banner galat lama tidak perlu ditagih lagi).
 */
export function galatTerakhir(daftar: readonly EventGalat[]): BannerGalat | null {
  for (let i = daftar.length - 1; i >= 0; i--) {
    const e = daftar[i]
    if (e.jenis === 'hasil' || e.jenis === 'pesan_user') return null
    if (e.jenis !== 'error') continue
    const bentuk = bentukGalat(e.isi, e.id)
    if (bentuk === null) continue
    return { ...bentuk, judul: judulBanner(bentuk) }
  }
  return null
}

/** Judul banner: galat terputus selalu "Proses agent terputus" (B24), sisanya dari klasifikasi. */
export function judulBanner(bentuk: BentukGalat): string {
  return bentuk.terputus ? 'Proses agent terputus' : klasifikasiGalat(bentuk.teks).judul
}
