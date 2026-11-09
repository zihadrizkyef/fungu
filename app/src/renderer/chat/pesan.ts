/**
 * Mengubah kejadian agent (`event` dari database) jadi daftar item yang siap digambar
 * di panel chat. Semua fungsi di sini murni: tidak menyentuh React, DOM, atau IPC.
 */
import { BATAS_SUMBER_GAMBAR, bacaDataUrlGambar } from '@shared/gambar'
import { galatLoginClaude } from '@shared/login-claude'
import type { EventChat } from '@shared/tipe'

/** Satu baris pada tampilan diff. `' '` = konteks, `'-'` = dibuang, `'+'` = ditambah. */
export interface BarisDiff {
  tanda: ' ' | '-' | '+'
  teks: string
}

/** Lampiran yang tampil di balon pesan user (T-103); isi berkasnya tidak disimpan di event. */
export interface LampiranTampil {
  nama: string
  ukuran: number
  gambar: boolean
  thumb: string | null
  jalur: string | null
}

/** Kartu cadangan pesan CLI yang belum dikenali (T-122). `anak` terisi kalau beberapa pesan digabung. */
export interface ItemCli {
  jenis: 'cli'
  id: string
  judul: string
  /** Kategori singkat (mis. `hook`, `api_retry`); kosong kalau gabungan beda kategori. */
  kode: string
  /** JSON mentah dari CLI, sudah dirapikan untuk dibaca. */
  mentah: string
  anak: ItemCli[]
}

export type ItemChat =
  | ItemCli
  | { jenis: 'user'; id: string; teks: string; lampiran: LampiranTampil[] }
  | { jenis: 'teks'; id: string; teks: string; dariSubagent: boolean }
  | { jenis: 'thinking'; id: string; teks: string }
  | {
      jenis: 'tool'
      id: string
      alat: string
      ringkas: string
      masukan: string
      keluaran: string | null
      /** Gambar yang dikembalikan tool (Read gambar, screenshot) sebagai `data:` URL (T-084). */
      gambar: string[]
      keadaan: 'jalan' | 'ok' | 'gagal'
    }
  | {
      jenis: 'diff'
      id: string
      berkas: string
      baris: BarisDiff[]
      ditambah: number
      dibuang: number
      /** Usulan agent: 'jalan' = belum diterapkan (menunggu izin/hasil), 'ok' = berkas sudah berubah (T-101). */
      keadaan: 'jalan' | 'ok' | 'gagal'
    }
  | { jenis: 'galat'; id: string; teks: string }
  /** CLI menolak token Claude (belum login / dicabut): kartu "Perlu login Claude" (T-108). */
  | { jenis: 'login'; id: string; pesan: string }
  | {
      jenis: 'izin'
      id: string
      /** Id permintaan dari main; dipakai saat menjawab. */
      kode: string
      alat: string
      ringkas: string
      detail: string | null
      /** Pilihan "jangan tanya lagi" dari CLI (T-102); `null` = hanya Boleh / Jangan dulu. */
      pilihan: { label: string; keterangan: string } | null
      /** Pertanyaan berpilihan dari agent (`AskUserQuestion`); `null` = kartu izin biasa. */
      pertanyaan: PertanyaanTampil[] | null
      /** `null` = belum dijawab; `terus` = Boleh + jangan tanya lagi. */
      jawab: 'boleh' | 'terus' | 'jangan' | null
      /** Jawaban kartu pertanyaan (teks pertanyaan → pilihan), setelah dijawab. */
      jawaban: Record<string, string> | null
    }

export interface PertanyaanTampil {
  pertanyaan: string
  judul: string
  banyak: boolean
  pilihan: { label: string; keterangan: string }[]
}

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Ambil teks dari nilai yang mungkin string, array blok, atau kosong. */
export function teksDari(nilai: unknown): string {
  if (typeof nilai === 'string') return nilai
  if (Array.isArray(nilai)) {
    return nilai
      .map((b) => (adalahObjek(b) && typeof b.text === 'string' ? b.text : ''))
      .filter((t) => t !== '')
      .join('\n')
  }
  return ''
}

/** Blok `message.content` (Claude) sebagai daftar objek. String biasa jadi satu blok teks. */
function blokPesan(mentah: Objek): Objek[] {
  const pesan = mentah.message
  if (!adalahObjek(pesan)) return []
  if (typeof pesan.content === 'string') {
    return pesan.content === '' ? [] : [{ type: 'text', text: pesan.content }]
  }
  if (!Array.isArray(pesan.content)) return []
  return pesan.content.filter(adalahObjek)
}

/** Nama berkas yang disentuh tool, kalau ada. */
function berkasDari(masukan: Objek): string | null {
  for (const kunci of ['file_path', 'path', 'notebook_path', 'filePath']) {
    const nilai = masukan[kunci]
    if (typeof nilai === 'string' && nilai !== '') return nilai
  }
  return null
}

/**
 * Label pendek untuk kartu tool, bahasa manusia.
 * Contoh: `Read` → "Baca berkas", `Bash` → "Jalankan perintah", `Edit` → "Ubah berkas".
 */
export function ringkasAlat(nama: string, masukan: Objek): string {
  const berkas = berkasDari(masukan)
  const pendek = berkas ? berkas.split(/[\\/]/).pop() : null
  switch (nama.toLowerCase()) {
    case 'read':
      return pendek ? `Baca ${pendek}` : 'Baca berkas'
    case 'write':
      return pendek ? `Tulis ${pendek}` : 'Tulis berkas'
    case 'edit':
    case 'multiedit':
    case 'str_replace':
      return pendek ? `Ubah ${pendek}` : 'Ubah berkas'
    case 'bash':
    case 'shell':
    case 'run':
      return 'Jalankan perintah'
    case 'grep':
    case 'glob':
    case 'search':
      return 'Cari di berkas'
    case 'webfetch':
    case 'fetch':
      return 'Ambil halaman web'
    case 'task':
    case 'agent':
      return 'Jalankan subagent'
    case 'skill': {
      // Isi skill tidak ditampilkan (T-117); kartunya cukup menyebut skill yang dimuat.
      const nama = typeof masukan.skill === 'string' ? masukan.skill.trim() : ''
      return nama === '' ? 'Muat skill' : `Muat skill ${nama}`
    }
    default:
      return nama === '' ? 'Pakai tool' : nama
  }
}

/** Masukan tool sebagai teks yang enak dibaca: perintah shell apa adanya, sisanya JSON rapi. */
export function masukanTeks(masukan: Objek): string {
  const perintah = masukan.command ?? masukan.cmd
  if (typeof perintah === 'string' && perintah !== '') return perintah
  try {
    return JSON.stringify(masukan, null, 2)
  } catch {
    return ''
  }
}

/** Batas baris yang dihitung LCS; lebih dari ini ditampilkan sebagai "dibuang semua / ditambah semua". */
const BATAS_DIFF = 600

/**
 * Diff sederhana dua teks: baris yang sama dipertahankan sebagai konteks,
 * sisanya ditandai `-`/`+`. Cukup untuk perubahan kecil khas agent.
 */
export function diffBaris(lama: string, baru: string): BarisDiff[] {
  const a = lama === '' ? [] : lama.split('\n')
  const b = baru === '' ? [] : baru.split('\n')
  if (a.length > BATAS_DIFF || b.length > BATAS_DIFF) {
    return [
      ...a.map((teks) => ({ tanda: '-' as const, teks })),
      ...b.map((teks) => ({ tanda: '+' as const, teks }))
    ]
  }
  // lcs[i][j] = panjang LCS dari a[i..] dan b[j..]
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  )
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i]![j] =
        a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!)
    }
  }
  const hasil: BarisDiff[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      hasil.push({ tanda: ' ', teks: a[i]! })
      i++
      j++
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      hasil.push({ tanda: '-', teks: a[i]! })
      i++
    } else {
      hasil.push({ tanda: '+', teks: b[j]! })
      j++
    }
  }
  for (; i < a.length; i++) hasil.push({ tanda: '-', teks: a[i]! })
  for (; j < b.length; j++) hasil.push({ tanda: '+', teks: b[j]! })
  return hasil
}

/** Diff dari masukan tool ubah-berkas (`Edit`/`MultiEdit`). `null` kalau tool itu bukan pengubah berkas. */
export function diffDariTool(
  nama: string,
  masukan: Objek
): { berkas: string; baris: BarisDiff[]; ditambah: number; dibuang: number } | null {
  const daftarUbah = Array.isArray(masukan.edits) ? masukan.edits.filter(adalahObjek) : [masukan]
  const potongan: string[][] = []
  for (const u of daftarUbah) {
    const lama = typeof u.old_string === 'string' ? u.old_string : null
    const baru = typeof u.new_string === 'string' ? u.new_string : null
    if (lama === null && baru === null) continue
    potongan.push(diffBaris(lama ?? '', baru ?? '').map((b) => `${b.tanda}${b.teks}`))
  }
  if (potongan.length === 0) return null
  const baris: BarisDiff[] = []
  potongan.forEach((p, i) => {
    if (i > 0) baris.push({ tanda: ' ', teks: '⋯' })
    for (const s of p) {
      const tanda = s.slice(0, 1) as BarisDiff['tanda']
      baris.push({ tanda, teks: s.slice(1) })
    }
  })
  return {
    berkas: berkasDari(masukan) ?? ringkasAlat(nama, masukan),
    baris,
    ditambah: baris.filter((b) => b.tanda === '+').length,
    dibuang: baris.filter((b) => b.tanda === '-').length
  }
}

function pilihanIzin(v: unknown): { label: string; keterangan: string } | null {
  if (!adalahObjek(v) || typeof v.label !== 'string' || v.label === '') return null
  return { label: v.label, keterangan: typeof v.keterangan === 'string' ? v.keterangan : '' }
}

/** Pertanyaan berpilihan di event `izin`; `null` bila tak ada atau bentuknya rusak. */
export function pertanyaanDariEvent(v: unknown): PertanyaanTampil[] | null {
  if (!Array.isArray(v)) return null
  const hasil: PertanyaanTampil[] = []
  for (const q of v) {
    if (!adalahObjek(q) || typeof q.pertanyaan !== 'string' || !Array.isArray(q.pilihan)) continue
    const pilihan = q.pilihan
      .filter(adalahObjek)
      .flatMap((o) =>
        typeof o.label === 'string' && o.label !== ''
          ? [{ label: o.label, keterangan: typeof o.keterangan === 'string' ? o.keterangan : '' }]
          : []
      )
    if (pilihan.length === 0) continue
    hasil.push({
      pertanyaan: q.pertanyaan,
      judul: typeof q.judul === 'string' ? q.judul : '',
      banyak: q.banyak === true,
      pilihan
    })
  }
  return hasil.length > 0 ? hasil : null
}

/** Jawaban satu pertanyaan untuk CLI: pilihan yang dicentang + ketikan sendiri, dipisah koma (T-113). */
export function jawabanPertanyaan(pilihan: string[], tulisan: string): string {
  return [...pilihan, tulisan.trim()].filter((t) => t !== '').join(', ')
}

const escapeRegex = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Pecah jawaban yang sudah terkirim menjadi pilihan yang dikenal + sisanya (ketikan sendiri),
 * untuk ringkasan kartu pertanyaan (T-113).
 */
export function ringkasJawaban(
  q: PertanyaanTampil,
  nilai: string | undefined
): { pilihan: string[]; tulisan: string } {
  let sisa = nilai ?? ''
  const pilihan: string[] = []
  for (const p of q.pilihan) {
    const pola = new RegExp(`(^|, )${escapeRegex(p.label)}(?=, |$)`)
    if (!pola.test(sisa)) continue
    pilihan.push(p.label)
    sisa = sisa.replace(pola, '')
  }
  return { pilihan, tulisan: sisa.replace(/^, /, '').trim() }
}

/** Pisahkan akhiran "(Recommended)" / "(Disarankan)" dari label pilihan agent (T-110). */
export function pecahSaran(label: string): { teks: string; saran: boolean } {
  const cocok = /\s*\((?:recommended|disarankan)\)\s*$/i.exec(label)
  return cocok === null
    ? { teks: label, saran: false }
    : { teks: label.slice(0, cocok.index), saran: true }
}

/** Keterangan lampiran yang tersimpan di event `pesan_user` (T-103). */
export function lampiranDariEvent(nilai: unknown): LampiranTampil[] {
  if (!Array.isArray(nilai)) return []
  const hasil: LampiranTampil[] = []
  for (const b of nilai) {
    if (!adalahObjek(b)) continue
    hasil.push({
      nama: typeof b.nama === 'string' && b.nama !== '' ? b.nama : 'lampiran',
      ukuran: typeof b.ukuran === 'number' ? b.ukuran : 0,
      gambar: b.gambar === true,
      thumb: typeof b.thumb === 'string' ? b.thumb : null,
      jalur: typeof b.jalur === 'string' ? b.jalur : null
    })
  }
  return hasil
}

/** Satu event tersimpan → satu atau beberapa item chat. */
export function uraiEvent(e: EventChat): ItemChat[] {
  let mentah: unknown
  try {
    mentah = JSON.parse(e.isi)
  } catch {
    return []
  }
  if (!adalahObjek(mentah)) return []
  const id = `e${e.id}`
  const hasil: ItemChat[] = []
  const blok = blokPesan(mentah)
  const dariSubagent = e.parent_tool_id !== null && e.parent_tool_id !== ''

  // Suntikan CLI (isi skill yang dipanggil, dsb) bukan percakapan: jangan digambar (T-117).
  if (e.jenis === 'suntikan') return []

  // Pesan user biasa (bukan hasil tool) langsung jadi balon kanan. Lampiran ikut ditampilkan.
  if (e.jenis === 'pesan_user') {
    const isi = adalahObjek(mentah.message) ? mentah.message.content : mentah.content
    // Data lama: suntikan CLI sempat tersimpan sebagai `pesan_user` berbentuk blok isi. Ketikan
    // user selalu berupa teks biasa, jadi yang berbentuk blok dilewati.
    if (Array.isArray(isi)) return []
    const teks = teksDari(isi)
    const lampiran = lampiranDariEvent(mentah.lampiran)
    if (teks.trim() === '' && lampiran.length === 0) return []
    return [{ jenis: 'user', id, teks, lampiran }]
  }

  // Permintaan izin: satu kartu dengan tombol jawab (T-033).
  if (e.jenis === 'izin') {
    return [
      {
        jenis: 'izin',
        id,
        kode: typeof mentah.id === 'string' ? mentah.id : '',
        alat: typeof mentah.alat === 'string' ? mentah.alat : 'Alat',
        ringkas: typeof mentah.ringkas === 'string' ? mentah.ringkas : 'Minta izin',
        detail: typeof mentah.detail === 'string' ? mentah.detail : null,
        pilihan: pilihanIzin(mentah.pilihan),
        pertanyaan: pertanyaanDariEvent(mentah.pertanyaan),
        jawab: null,
        jawaban: null
      }
    ]
  }
  if (e.jenis === 'izin_jawab') return []

  blok.forEach((b, i) => {
    const jenisBlok = typeof b.type === 'string' ? b.type : ''
    const kunci = `${id}b${i}`
    if (jenisBlok === 'text') {
      const teks = teksDari(b.text)
      if (teks.trim() === '') return
      // Galat autentikasi datang sebagai teks asisten sintetis: jadikan kartu login, bukan balon.
      if (galatLoginClaude(mentah)) hasil.push({ jenis: 'login', id: kunci, pesan: teks })
      else hasil.push({ jenis: 'teks', id: kunci, teks, dariSubagent })
      return
    }
    if (jenisBlok === 'thinking' || jenisBlok === 'redacted_thinking') {
      const teks = teksDari(b.thinking ?? b.data)
      if (teks.trim() !== '') hasil.push({ jenis: 'thinking', id: kunci, teks })
      return
    }
    if (jenisBlok === 'tool_use') {
      const nama = typeof b.name === 'string' ? b.name : ''
      const masukan = adalahObjek(b.input) ? b.input : {}
      hasil.push({
        jenis: 'tool',
        id: kunci,
        alat: nama,
        ringkas: ringkasAlat(nama, masukan),
        masukan: masukanTeks(masukan),
        keluaran: null,
        gambar: [],
        keadaan: 'jalan'
      })
      const diff = diffDariTool(nama, masukan)
      if (diff) hasil.push({ jenis: 'diff', id: `${kunci}d`, ...diff, keadaan: 'jalan' })
    }
  })

  if (e.jenis === 'cli_lain') {
    const rapi = JSON.stringify(mentah, null, 2)
    hasil.push({
      jenis: 'cli',
      id,
      judul: judulCli(mentah),
      kode: kodeCli(mentah),
      mentah:
        rapi.length > BATAS_MENTAH
          ? `${rapi.slice(0, BATAS_MENTAH)}
…`
          : rapi,
      anak: []
    })
  }

  if (e.jenis === 'error') {
    const pesan = teksDari(mentah.pesan ?? mentah.message ?? mentah.error) || 'Ada kendala.'
    hasil.push({ jenis: 'galat', id, teks: pesan })
  }
  return hasil
}

const BATAS_MENTAH = 8000

const teksAtauKosong = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Kategori singkat sebuah pesan CLI: `hook`, `tugas`, atau subtype/tipenya. */
export function kodeCli(mentah: Objek): string {
  const sub = teksAtauKosong(mentah.subtype)
  const dasar = sub !== '' ? sub : teksAtauKosong(mentah.type)
  if (dasar.startsWith('hook_')) return 'hook'
  if (dasar.startsWith('task_') || dasar === 'background_tasks_changed') return 'tugas'
  return dasar
}

/** Judul satu baris untuk pesan CLI yang belum dikenali. */
export function judulCli(mentah: Objek): string {
  const sub = teksAtauKosong(mentah.subtype)
  const nama = teksAtauKosong(mentah.hook_name)
  switch (sub) {
    case 'hook_started':
      return nama ? `Hook ${nama} jalan` : 'Hook jalan'
    case 'hook_response': {
      const akhir = mentah.outcome === 'error' ? 'gagal' : 'selesai'
      return nama ? `Hook ${nama} ${akhir}` : `Hook ${akhir}`
    }
    case 'api_retry':
      return typeof mentah.attempt === 'number' && typeof mentah.max_retries === 'number'
        ? `Mencoba lagi (${mentah.attempt} dari ${mentah.max_retries})`
        : 'Mencoba lagi'
    case 'task_started':
      return `Tugas mulai${teksAtauKosong(mentah.description) ? `: ${teksAtauKosong(mentah.description)}` : ''}`
    case 'task_notification':
      return `Tugas ${mentah.status === 'completed' ? 'selesai' : mentah.status === 'failed' ? 'gagal' : 'berhenti'}`
    case 'permission_denied':
      return `Izin ditolak${teksAtauKosong(mentah.tool_name) ? `: ${teksAtauKosong(mentah.tool_name)}` : ''}`
    case 'notification':
    case 'informational':
    case 'local_command_output': {
      const isi = (teksAtauKosong(mentah.text) || teksAtauKosong(mentah.content))
        .split('\n')[0]
        .trim()
      if (isi !== '') return isi.length > 80 ? `${isi.slice(0, 80)}…` : isi
    }
  }
  const dasar = sub !== '' ? sub : teksAtauKosong(mentah.type)
  return `Pesan CLI: ${dasar || 'tanpa nama'}`
}

/** Gabungkan kartu CLI yang berurutan jadi satu kartu bergrup ("N pesan CLI lain"). */
export function gabungkanCli(items: ItemChat[]): ItemChat[] {
  const hasil: ItemChat[] = []
  let antre: ItemCli[] = []
  const tuang = (): void => {
    if (antre.length === 1) hasil.push(antre[0])
    else if (antre.length > 1) {
      const kode = new Set(antre.map((a) => a.kode))
      hasil.push({
        jenis: 'cli',
        id: `${antre[0].id}g`,
        judul: `${antre.length} pesan CLI lain`,
        kode: kode.size === 1 ? antre[0].kode : '',
        mentah: '',
        anak: antre
      })
    }
    antre = []
  }
  for (const it of items) {
    if (it.jenis === 'cli') antre.push(it)
    else {
      tuang()
      hasil.push(it)
    }
  }
  tuang()
  return hasil
}

/** Isi `tool_result` (teks panjang dipotong supaya panel tetap ringan). */
const BATAS_KELUARAN = 4000

/** Paling banyak gambar yang ditampilkan dari satu hasil tool. */
export const BATAS_GAMBAR_ALAT = 8

/**
 * Gambar di dalam `content` sebuah `tool_result` (blok `{type:'image', source:{type:'base64'}}`,
 * bentuk yang dipakai Claude CLI untuk Read gambar) → `data:` URL. Blok yang jenisnya bukan
 * gambar, bukan base64, atau lebih besar dari batas disimpan diabaikan diam-diam.
 */
export function gambarDariHasilAlat(content: unknown): string[] {
  if (!Array.isArray(content)) return []
  const hasil: string[] = []
  for (const b of content) {
    if (!adalahObjek(b) || b.type !== 'image' || !adalahObjek(b.source)) continue
    const s = b.source
    if (s.type !== 'base64' || typeof s.media_type !== 'string' || typeof s.data !== 'string')
      continue
    const url = `data:${s.media_type};base64,${s.data}`
    if (url.length > BATAS_SUMBER_GAMBAR || bacaDataUrlGambar(url) === null) continue
    hasil.push(url)
    if (hasil.length >= BATAS_GAMBAR_ALAT) break
  }
  return hasil
}

/**
 * Teks pesan user terakhir sebelum posisi `sebelum` (untuk "Kirim ulang" setelah login, T-108).
 * `null` bila tidak ada atau hanya lampiran (lampiran tidak ikut dikirim ulang).
 */
export function pesanBelumTerjawab(items: readonly ItemChat[], sebelum: number): string | null {
  for (let i = Math.min(sebelum, items.length) - 1; i >= 0; i--) {
    const it = items[i]
    if (it.jenis === 'user') return it.teks.trim() === '' ? null : it.teks
  }
  return null
}

/** Seluruh riwayat satu chat → daftar item, dengan hasil tool ditempel ke kartu tool-nya. */
export function susunPesan(events: EventChat[]): ItemChat[] {
  const hasil: ItemChat[] = []
  /** id tool dari provider → posisi kartu tool di `hasil`. */
  const petaTool = new Map<string, number>()

  for (const e of events) {
    const items = uraiEvent(e)
    let mentah: Objek | null
    try {
      const nilai: unknown = JSON.parse(e.isi)
      mentah = adalahObjek(nilai) ? nilai : null
    } catch {
      mentah = null
    }

    // Jawaban izin menandai kartu izin yang bersangkutan, bukan jadi balon baru.
    if (e.jenis === 'izin_jawab' && mentah && typeof mentah.id === 'string') {
      const posisi = hasil.findIndex((h) => h.jenis === 'izin' && h.kode === mentah.id)
      const kartu = hasil[posisi]
      if (kartu && kartu.jenis === 'izin') {
        const jawab = mentah.boleh !== true ? 'jangan' : mentah.terus === true ? 'terus' : 'boleh'
        const jawaban = adalahObjek(mentah.jawaban)
          ? Object.fromEntries(
              Object.entries(mentah.jawaban).filter(
                (p): p is [string, string] => typeof p[1] === 'string'
              )
            )
          : null
        hasil[posisi] = { ...kartu, jawab, jawaban }
      }
      continue
    }

    // Hasil tool menempel ke kartu tool yang sudah tampil.
    const blok = mentah ? blokPesan(mentah) : []
    for (const b of blok) {
      if (b.type !== 'tool_result') continue
      const idTool = typeof b.tool_use_id === 'string' ? b.tool_use_id : ''
      const posisi = petaTool.get(idTool)
      if (posisi === undefined) continue
      const kartu = hasil[posisi]
      if (!kartu || kartu.jenis !== 'tool') continue
      const keluaran = teksDari(b.content)
      hasil[posisi] = {
        ...kartu,
        keluaran:
          keluaran.length > BATAS_KELUARAN ? `${keluaran.slice(0, BATAS_KELUARAN)}\n…` : keluaran,
        gambar: gambarDariHasilAlat(b.content),
        keadaan: b.is_error === true ? 'gagal' : 'ok'
      }
      // Diff-nya baru dianggap terapan setelah hasil alat datang (bukan saat usulan muncul).
      const sesudah = hasil[posisi + 1]
      if (sesudah && sesudah.jenis === 'diff' && sesudah.id === `${kartu.id}d`) {
        hasil[posisi + 1] = { ...sesudah, keadaan: b.is_error === true ? 'gagal' : 'ok' }
      }
    }

    // Catat id tool supaya `tool_result` berikutnya bisa menemukannya.
    const idTool = blok
      .filter((b) => b.type === 'tool_use')
      .map((b) => (typeof b.id === 'string' ? b.id : ''))
    let urutan = 0
    for (const item of items) {
      hasil.push(item)
      if (item.jenis === 'tool') {
        const idDari = idTool[urutan] ?? ''
        if (idDari !== '') petaTool.set(idDari, hasil.length - 1)
        urutan++
      }
    }
  }
  return gabungkanCli(hasil)
}

/** Teks bertahap dari event delta (`stream_event` Claude atau `text_delta` commandcode). */
export function uraiDelta(mentah: unknown): { jenis: 'teks' | 'thinking'; teks: string } | null {
  if (!adalahObjek(mentah)) return null
  const dalam = adalahObjek(mentah.event) ? mentah.event : mentah
  const delta = adalahObjek(dalam.delta) ? dalam.delta : null
  if (delta) {
    if (delta.type === 'text_delta') {
      const t = teksDari(delta.text)
      return t === '' ? null : { jenis: 'teks', teks: t }
    }
    if (delta.type === 'thinking_delta') {
      const t = teksDari(delta.thinking)
      return t === '' ? null : { jenis: 'thinking', teks: t }
    }
  }
  if (dalam.type === 'text_delta') {
    const t = teksDari(dalam.delta)
    return t === '' ? null : { jenis: 'teks', teks: t }
  }
  return null
}

/** Id tetap untuk balon yang sedang tumbuh; diganti `uraiEvent` saat pesannya sudah utuh. */
export const ID_HIDUP = 'hidup'

/** Tempelkan delta ke balon terakhir yang sejenis (atau mulai balon baru). */
export function tambahDelta(
  items: ItemChat[],
  delta: { jenis: 'teks' | 'thinking'; teks: string }
): ItemChat[] {
  const akhir = items[items.length - 1]
  if (akhir && akhir.id === ID_HIDUP && akhir.jenis === delta.jenis) {
    return [...items.slice(0, -1), { ...akhir, teks: akhir.teks + delta.teks }]
  }
  return delta.jenis === 'teks'
    ? [...items, { jenis: 'teks', id: ID_HIDUP, teks: delta.teks, dariSubagent: false }]
    : [...items, { jenis: 'thinking', id: ID_HIDUP, teks: delta.teks }]
}
