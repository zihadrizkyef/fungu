/**
 * Logika murni komposer panel chat (T-068): sumber AI mana yang dipakai dan kapan
 * pesan boleh dikirim. Tidak menyentuh React atau IPC.
 */
import type { LampiranMasuk } from '@shared/lampiran'
import type { ModelClaude, ProviderTampil, Sesi, SumberTerakhir } from '@shared/tipe'
import { LEVEL_EFFORT_CLI } from '@shared/konstanta'

/** Pilihan sumber AI untuk satu chat. `model` null = provider belum bisa dipakai. */
export interface Sumber {
  provider_id: number | null
  model: string | null
  /** Level effort pilihan; null = model ini tidak punya level effort. */
  effort: string | null
}

/** Alias model Claude yang ditawarkan (`--model`), urut dari paling mampu. */
export const MODEL_CLAUDE: readonly { nilai: string; label: string }[] = [
  { nilai: 'fable', label: 'Fable' },
  { nilai: 'opus', label: 'Opus' },
  { nilai: 'sonnet', label: 'Sonnet' },
  { nilai: 'haiku', label: 'Haiku' }
]

/**
 * Model yang dipakai bila user belum memilih: alias yang juga jadi bawaan Claude Code.
 * Ditampilkan apa adanya di komposer supaya chip tidak berbunyi "bawaan" (T-074).
 */
export const MODEL_BAWAAN_CLAUDE = 'sonnet'

/** Level effort yang dikenal `claude --effort`. */
export const EFFORT_CLAUDE: readonly string[] = LEVEL_EFFORT_CLI

/** Level effort yang dipakai bila user belum memilih; juga bawaan Claude Code. */
export const EFFORT_BAWAAN = 'high'

export interface PilihanModel {
  /** Nilai yang dikirim ke agent (alias atau nama penuh model). */
  nilai: string
  label: string
  /** Keterangan pendukung dari CLI/provider; ikut dicari di kolom cari model (A42). */
  ket?: string
}

/** Nama model yang enak dibaca: `claude-sonnet-5-5` → "Sonnet 5.5", `opus` → "Opus". */
export function labelModel(nama: string): string {
  const bagian = nama
    .toLowerCase()
    .split(/[-_ .]+/)
    .filter(Boolean)
  const awal = bagian.findIndex((b) => MODEL_CLAUDE.some((m) => m.nilai === b))
  if (awal < 0) return nama
  const label = MODEL_CLAUDE.find((m) => m.nilai === bagian[awal])?.label ?? nama
  // Angka versi ikut tampil; nomor tanggal (8 digit) dibuang.
  const versi = bagian.slice(awal + 1).filter((b) => /^\d{1,2}$/.test(b))
  return versi.length > 0 ? `${label} ${versi.join('.')}` : label
}

/** Nama level effort untuk chip: `high` → "High". */
export function labelEffort(level: string): string {
  return level.charAt(0).toUpperCase() + level.slice(1)
}

/**
 * Isi dropdown model. Claude: daftar dari CLI (`katalog`, sama dengan `/model`); kalau CLI belum
 * menjawab, alias bawaan. Model yang sudah tercatat di sesi selalu ikut tampil.
 * Provider lain: model milik provider itu.
 */
export function pilihanModel(
  p: ProviderTampil | undefined,
  sekarang: string | null,
  katalog?: ModelClaude[] | null
): PilihanModel[] {
  if (!p) return []
  if (p.jenis === 'cli_claude') {
    const daftar: PilihanModel[] = katalog?.length
      ? katalog.map((m) =>
          m.deskripsi === ''
            ? { nilai: m.nilai, label: m.label }
            : { nilai: m.nilai, label: m.label, ket: m.deskripsi }
        )
      : MODEL_CLAUDE.map((m) => ({ nilai: m.nilai, label: m.label }))
    const dipakai = sekarang ?? modelBawaan(p)
    if (dipakai !== null && !daftar.some((m) => m.nilai === dipakai)) {
      daftar.unshift({ nilai: dipakai, label: labelModel(dipakai) })
    }
    return daftar
  }
  // Model provider custom: batas konteksnya (kalau diisi) jadi keterangan yang bisa dicari.
  return p.model.map((m) =>
    m.konteks === null
      ? { nilai: m.nama, label: m.nama }
      : { nilai: m.nama, label: m.nama, ket: `${m.konteks.toLocaleString('id-ID')} token konteks` }
  )
}

/** Level effort yang boleh dipilih untuk model ini; kosong = tidak ada pilihan effort. */
export function pilihanEffort(
  p: ProviderTampil | undefined,
  model: string | null,
  katalog?: ModelClaude[] | null
): string[] {
  if (!p) return []
  if (p.jenis === 'cli_claude') {
    // Level per model datang dari CLI. Model yang tidak ada di daftar (mis. nama penuh lama di
    // sesi) memakai semua level yang dikenal `--effort`.
    const cocok = katalog?.find((m) => m.nilai === model)
    return cocok ? [...cocok.effort] : [...EFFORT_CLAUDE]
  }
  if (p.jenis === 'cli_claude_custom') {
    // CLI hanya menerima level yang dikenal `--effort`; level lain milik gateway tidak dikirim.
    const level = p.model.find((m) => m.nama === model)?.effort ?? []
    return level.filter((l) => EFFORT_CLAUDE.includes(l))
  }
  if (p.jenis === 'openai_compat') return p.model.find((m) => m.nama === model)?.effort ?? []
  return []
}

/** Effort tetap sah untuk model ini; kalau tidak, kembali ke bawaan (null). */
export function rapikanEffort(
  p: ProviderTampil | undefined,
  model: string | null,
  effort: string | null,
  katalog?: ModelClaude[] | null
): string | null {
  return effort !== null && pilihanEffort(p, model, katalog).includes(effort) ? effort : null
}

/** Level effort bawaan untuk model ini; null = model tanpa level effort. */
export function effortBawaan(
  p: ProviderTampil | undefined,
  model: string | null,
  katalog?: ModelClaude[] | null
): string | null {
  const daftar = pilihanEffort(p, model, katalog)
  if (daftar.length === 0) return null
  return daftar.includes(EFFORT_BAWAAN) ? EFFORT_BAWAAN : daftar[0]
}

/** Provider yang boleh dipakai chat: hanya yang tersambung (K-25). */
export function providerTersambung(daftar: ProviderTampil[]): ProviderTampil[] {
  return daftar.filter((p) => p.aktif === 1)
}

/**
 * Model bawaan satu provider: `model_default`, alias Claude, atau model pertama provider custom.
 * Selalu nama yang tegas (bukan "bawaan") supaya chip di komposer jujur (T-074).
 */
export function modelBawaan(p: ProviderTampil | undefined): string | null {
  if (!p) return null
  if (p.model_default) return p.model_default
  if (p.jenis === 'cli_claude') return MODEL_BAWAAN_CLAUDE
  if (p.jenis === 'openai_compat' || p.jenis === 'cli_claude_custom') {
    return p.model[0]?.nama ?? null
  }
  return null
}

/** Sumber awal untuk satu provider: model dan effort bawaannya. */
export function sumberUntukProvider(p: ProviderTampil | undefined): Sumber {
  if (!p) return { provider_id: null, model: null, effort: null }
  const model = rapikanModel(p, null)
  return { provider_id: p.id, model, effort: effortBawaan(p, model) }
}

/**
 * Sumber awal panel: ikut sesi bila provider-nya masih tersambung, selain itu provider
 * tersambung pertama. Chat baru (belum punya sesi) langsung dapat pilihan pertama.
 */
export function sumberAwal(
  daftar: ProviderTampil[],
  sesi: Sesi | null,
  /** Pilihan terakhir di grup induk; hanya dipakai chat yang belum punya sesi (T-091). */
  induk: SumberTerakhir | null = null
): Sumber {
  const siap = providerTersambung(daftar)
  const milikSesi = siap.find((p) => p.id === sesi?.provider_id)
  if (!sesi && induk) {
    const pInduk = siap.find((p) => p.id === induk.provider_id)
    if (pInduk) {
      const model = rapikanModel(pInduk, induk.model)
      const effort = rapikanEffort(pInduk, model, induk.effort) ?? effortBawaan(pInduk, model)
      return { provider_id: pInduk.id, model, effort }
    }
  }
  const p = milikSesi ?? siap[0]
  if (!p) return { provider_id: null, model: null, effort: null }
  const model = rapikanModel(p, milikSesi ? (sesi?.model ?? null) : null)
  const effort =
    (milikSesi ? rapikanEffort(p, model, sesi?.effort ?? null) : null) ?? effortBawaan(p, model)
  return { provider_id: p.id, model, effort }
}

/** Pilihan model yang tetap sah untuk provider ini; kalau tidak, jatuh ke model bawaan. */
export function rapikanModel(p: ProviderTampil | undefined, model: string | null): string | null {
  if (!p) return null
  if (p.jenis === 'cli_claude') {
    // Alias maupun nama penuh yang sudah tercatat boleh dipakai apa adanya.
    if (model !== null && model.trim() !== '') return model
    return modelBawaan(p)
  }
  if (model !== null && p.model.some((m) => m.nama === model)) return model
  if (p.jenis === 'cli_claude_custom' || p.jenis === 'openai_compat') return modelBawaan(p)
  return p.model_default
}

/** Nama pendek folder kerja untuk chip, mis. `D:/kerja/proyek` → "proyek". */
export function namaFolder(path: string): string {
  const bersih = path.replace(/[/\\]+$/, '')
  const bagian = bersih.split(/[/\\]/).filter(Boolean)
  return bagian[bagian.length - 1] ?? path
}

/** Pesan boleh dikirim bila ada isi dan agent tidak sedang bekerja. */
export function bolehKirim(teks: string, jalan: boolean): boolean {
  return !jalan && teks.trim() !== ''
}

/** Satu pesan yang mengantre: teksnya dan lampiran yang ikut terkirim bersama pesan itu (T-103). */
export interface PesanAntre {
  teks: string
  lampiran: LampiranMasuk[]
}

/** Provider yang menjaga satu proses hidup: pesan baru bisa ditulis ke giliran yang berjalan (T-086). */
export function bisaSisip(provider: Pick<ProviderTampil, 'jenis'> | undefined): boolean {
  return provider?.jenis === 'cli_claude' || provider?.jenis === 'cli_claude_custom'
}

/** Apa yang dilakukan sebuah penekanan Enter di kotak tulis. */
export type AksiEnter = 'kirim' | 'antre' | 'sisip' | 'baris' | 'abaikan'

/**
 * Enter kirim, Shift+Enter baris baru. Saat agent jalan: Enter mengikuti mode tindak lanjut
 * bawaan chat ini (antre atau sisip, A16), Ctrl+Enter melakukan kebalikannya. Provider yang
 * tidak bisa menyisipkan selalu mengantre.
 */
export function aksiEnter(
  tombol: { shift: boolean; ctrl: boolean },
  jalan: boolean,
  sisipBisa: boolean,
  mode: ModeTindakLanjut = TINDAK_LANJUT_BAWAAN
): AksiEnter {
  if (tombol.shift) return 'baris'
  if (!jalan) return 'kirim'
  const dasar = modeTindakLanjut(mode, sisipBisa)
  const mau = tombol.ctrl ? (dasar === 'sisip' ? 'antre' : 'sisip') : dasar
  return mau === 'sisip' && sisipBisa ? 'sisip' : 'antre'
}

/** Pesan yang mengantre: ditambah di belakang; isi kosong dan tanpa lampiran diabaikan. */
export function tambahAntre(
  antre: readonly PesanAntre[],
  teks: string,
  lampiran: LampiranMasuk[] = []
): PesanAntre[] {
  const isi = teks.trim()
  if (isi === '' && lampiran.length === 0) return [...antre]
  return [...antre, { teks: isi, lampiran }]
}

/** Ubah isi satu pesan antre; isi kosong = tidak berubah (lampirannya tetap). */
export function ubahAntre(antre: readonly PesanAntre[], i: number, teks: string): PesanAntre[] {
  const isi = teks.trim()
  return antre.map((t, n) => (n === i && isi !== '' ? { ...t, teks: isi } : t))
}

/** Buang satu pesan dari antre. */
export function buangAntre(antre: readonly PesanAntre[], i: number): PesanAntre[] {
  return antre.filter((_, n) => n !== i)
}

/** Teks yang tampil di daftar antrean: kalau hanya lampiran, sebut jumlahnya. */
export function labelAntre(p: PesanAntre): string {
  if (p.teks !== '') return p.teks
  return `${p.lampiran.length} lampiran`
}

/**
 * Antrean dikirim otomatis hanya saat agent diam, ada isi, tidak sedang mengirim, dan antrean
 * tidak ditahan (user menghentikan agent atau terjadi galat).
 */
export function saatnyaKirimAntre(s: {
  jalan: boolean
  mengirim: boolean
  ditahan: boolean
  jumlah: number
}): boolean {
  return !s.jalan && !s.mengirim && !s.ditahan && s.jumlah > 0
}

/* ===== Urut antrean (A14) =====
 *
 * Antrean hanya di memori (K-40), jadi urutannya pun tidak disimpan ke database. Seret dan
 * papan ketik sama-sama memakai `pindahAntre`; hasilnya langsung dipakai saat antrean dikirim
 * berurutan.
 */

/**
 * Pindahkan satu pesan antre ke tempat lain. `ke` = indeks jatuh pada daftar **asli** (0…n):
 * jatuh sebelum item ke-`ke`. Indeks di luar batas dijepit, dan jatuh di tempat sendiri
 * mengembalikan salinan apa adanya.
 */
export function pindahAntre(antre: readonly PesanAntre[], dari: number, ke: number): PesanAntre[] {
  const jumlah = antre.length
  if (dari < 0 || dari >= jumlah) return [...antre]
  const tujuan = Math.max(0, Math.min(jumlah, Math.trunc(ke)))
  if (tujuan === dari || tujuan === dari + 1) return [...antre]
  const salin = [...antre]
  const [satu] = salin.splice(dari, 1)
  if (satu === undefined) return [...antre]
  salin.splice(tujuan > dari ? tujuan - 1 : tujuan, 0, satu)
  return salin
}

/**
 * Indeks jatuh dari posisi pointer: berapa titik tengah item yang sudah dilewati. `tengah`
 * berisi titik tengah tiap item, urut atas ke bawah.
 */
export function indeksJatuh(titikY: number, tengah: readonly number[]): number {
  let i = 0
  while (i < tengah.length && titikY > (tengah[i] ?? Number.POSITIVE_INFINITY)) i++
  return i
}

/** Pindah satu item antre dengan papan ketik (Alt+↑/↓): hasilnya daftar dan indeks barunya. */
export function geserAntre(
  antre: readonly PesanAntre[],
  dari: number,
  arah: 1 | -1
): { daftar: PesanAntre[]; indeks: number } {
  const ke = arah === -1 ? dari - 1 : dari + 2
  const daftar = pindahAntre(antre, dari, ke)
  const indeks = Math.max(0, Math.min(daftar.length - 1, dari + arah))
  return { daftar, indeks }
}

/* ===== Mode tindak lanjut bawaan per chat (A16) ===== */

/** Awal kunci `localStorage` mode tindak lanjut per chat: `fungu:tindaklanjut:<id>`. */
export const PREFIKS_TINDAKLANJUT = 'fungu:tindaklanjut:'

/** Enter mengantre (bawaan) atau menyisip ke giliran yang berjalan. */
export type ModeTindakLanjut = 'antre' | 'sisip'

/** Mode bawaan chat baru: antre, sama dengan perilaku lama (K-40). */
export const TINDAK_LANJUT_BAWAAN: ModeTindakLanjut = 'antre'

/** Kunci penyimpanan mode tindak lanjut satu chat. */
export function kunciTindakLanjut(chatId: number): string {
  return `${PREFIKS_TINDAKLANJUT}${chatId}`
}

/** Mode dari nilai tersimpan; apa pun selain `sisip` dianggap antre. */
export function bacaTindakLanjut(mentah: string | null): ModeTindakLanjut {
  return mentah === 'sisip' ? 'sisip' : TINDAK_LANJUT_BAWAAN
}

/**
 * Mode yang benar-benar dipakai. Sisip hanya untuk provider yang bisa menyisipkan (Claude CLI,
 * K-40); provider lain tetap mengantre walau mode tersimpan `sisip`, supaya UI tidak menipu.
 */
export function modeTindakLanjut(mode: ModeTindakLanjut, sisipBisa: boolean): ModeTindakLanjut {
  return mode === 'sisip' && sisipBisa ? 'sisip' : 'antre'
}

/* ===== Banner pesan gagal terkirim (A18) ===== */

/**
 * Alasan galat kirim yang enak dibaca: buang bungkus IPC Electron dan awalan `Error:` dari main.
 */
export function alasanGalat(err: unknown): string {
  return (err instanceof Error ? err.message : String(err))
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim()
}

/** Satu baris ringkas isi pesan yang gagal, untuk cuplikan di banner. */
export function cuplikGagal(teks: string, maks = 90): string {
  const satu = teks.replace(/\s+/g, ' ').trim()
  if (satu.length <= maks) return satu
  return `${satu.slice(0, Math.max(1, maks - 1))}…`
}

/** Judul dialog konfirmasi hapus antrean (A15). */
export function judulHapusAntre(jumlah: number): string {
  return `Hapus ${jumlah.toLocaleString('id-ID')} pesan antrean?`
}

/* ===== Kartu saran prompt di chat kosong (A08) ===== */

/** Satu kartu titik mulai di chat yang belum punya pesan. */
export interface SaranPrompt {
  /** Judul kartu, mis. "Jelaskan isi proyek ini". */
  judul: string
  /** Keterangan satu baris di bawah judul. */
  ket: string
  /** Kalimat yang diisikan ke kotak tulis saat kartu diklik. */
  teks: string
}

/**
 * Titik mulai chat kosong. Saran yang menyebut folder kerja hanya muncul kalau chat memang
 * punya folder; tanpa folder, agent tidak bisa membaca proyek, jadi tawarannya diganti saran
 * yang tidak butuh berkas.
 */
export function saranPrompt(adaFolder: boolean): SaranPrompt[] {
  if (!adaFolder) {
    return [
      {
        judul: 'Bantu susun rencana',
        ket: 'pecah tugas besar jadi langkah kecil',
        teks: 'Bantu aku memecah tugas ini jadi langkah kecil yang bisa dikerjakan satu per satu: '
      },
      {
        judul: 'Bandingkan dua pilihan',
        ket: 'kelebihan, kekurangan, lalu saran',
        teks: 'Bandingkan dua pilihan ini dari kelebihan, kekurangan, dan mana yang kamu sarankan.\nA) \nB) '
      },
      {
        judul: 'Rapikan tulisanku',
        ket: 'lebih jelas dan singkat, maksud tetap',
        teks: 'Tolong rapikan draf berikut supaya lebih jelas dan singkat, tanpa mengubah maksudnya:\n\n'
      },
      {
        judul: 'Cari kemungkinan masalah',
        ket: 'apa yang bisa gagal dan cara mencegahnya',
        teks: 'Menurutmu apa yang paling mungkin gagal dari rencana ini, dan bagaimana cara mencegahnya? '
      }
    ]
  }
  return [
    {
      judul: 'Jelaskan isi proyek ini',
      ket: 'struktur, bagian inti, titik yang sering berubah',
      teks: 'Jelaskan isi proyek ini: struktur folder, bagian inti, dan di mana paling sering ada perubahan.'
    },
    {
      judul: 'Tinjau perubahan terakhir',
      ket: 'lihat diff, usulkan perbaikan kecil',
      teks: 'Tinjau perubahan terakhir di folder kerja, lalu usulkan perbaikan kecil yang aman.'
    },
    {
      judul: 'Buat tes yang belum ada',
      ket: 'cari fungsi tanpa tes, tulis tesnya',
      teks: 'Cari fungsi yang belum punya tes, lalu tulis tesnya satu per satu.'
    },
    {
      judul: 'Lacak galat dari log',
      ket: 'baca log terbaru, cari penyebabnya',
      teks: 'Baca log terakhir di folder kerja, temukan penyebab galatnya, lalu jelaskan singkat.'
    }
  ]
}

/* ===== Draf per chat & riwayat prompt (T-127) =====
 *
 * Disimpan di `localStorage` (bukan DB): sifatnya sementara, tidak perlu ikut backup atau
 * dicari, dan polanya sama dengan lebar panel. Semua fungsi di sini murni; pemanggil yang
 * membaca/menulis penyimpanan.
 */

/** Awal kunci `localStorage` draf per chat: `fungu:draf:<id>`. */
export const PREFIKS_DRAF = 'fungu:draf:'
/**
 * Nama event DOM yang disiarkan tiap kali draf satu chat disimpan atau dibuang. Draf hanya di
 * `localStorage`, dan penulisan di jendela yang sama tidak memicu event `storage`, jadi kanvas
 * (T-161) perlu disiarkan manual supaya penanda drafnya ikut segar.
 */
export const EVENT_DRAF_UBAH = 'fungu:draf-ubah'
/** Awal kunci `localStorage` riwayat prompt per chat: `fungu:riwayat:<id>`. */
export const PREFIKS_RIWAYAT = 'fungu:riwayat:'
/** Draf yang tidak tersentuh selama ini dibuang saat dibaca. */
export const UMUR_DRAF_MS = 30 * 24 * 60 * 60 * 1000
/** Jumlah prompt terakhir yang diingat per chat. */
export const BATAS_RIWAYAT = 30

/** Draf belum terkirim satu chat: isinya dan kapan terakhir disentuh. */
export interface DrafTersimpan {
  teks: string
  waktu: number
}

/** Satu prompt yang pernah terkirim di chat ini. */
export interface EntriRiwayat {
  teks: string
  waktu: number
}

/** Kunci penyimpanan draf satu chat. */
export function kunciDraf(chatId: number): string {
  return `${PREFIKS_DRAF}${chatId}`
}

/** Kunci penyimpanan riwayat prompt satu chat. */
export function kunciRiwayat(chatId: number): string {
  return `${PREFIKS_RIWAYAT}${chatId}`
}

/** Kotak yang hanya berisi spasi dianggap kosong: tidak ada yang perlu disimpan. */
export function layakSimpanDraf(teks: string): boolean {
  return teks.trim() !== ''
}

/**
 * Isi yang ditulis ke penyimpanan untuk draf ini; null = catatannya dibuang karena kotak
 * kosong (mis. pesan sudah terkirim).
 */
export function drafUntukDisimpan(teks: string, sekarang: number): string | null {
  if (!layakSimpanDraf(teks)) return null
  const draf: DrafTersimpan = { teks, waktu: sekarang }
  return JSON.stringify(draf)
}

/**
 * Draf dari nilai tersimpan. Rusak, kosong, atau lebih tua dari 30 hari dianggap tidak ada —
 * jadi draf yang lama ditinggal hilang sendiri, tanpa perlu pembersihan berkala.
 */
export function bacaDraf(mentah: string | null, sekarang: number): DrafTersimpan | null {
  if (mentah === null || mentah.trim() === '') return null
  let isi: unknown
  try {
    isi = JSON.parse(mentah)
  } catch {
    return null
  }
  if (typeof isi !== 'object' || isi === null) return null
  const { teks, waktu } = isi as Partial<DrafTersimpan>
  if (typeof teks !== 'string' || !layakSimpanDraf(teks)) return null
  if (typeof waktu !== 'number' || !Number.isFinite(waktu)) return null
  if (sekarang - waktu > UMUR_DRAF_MS) return null
  return { teks, waktu }
}

/** Riwayat prompt dari nilai tersimpan; rusak atau kosong = daftar kosong. */
export function bacaRiwayat(mentah: string | null): EntriRiwayat[] {
  if (mentah === null || mentah.trim() === '') return []
  let isi: unknown
  try {
    isi = JSON.parse(mentah)
  } catch {
    return []
  }
  if (!Array.isArray(isi)) return []
  const hasil: EntriRiwayat[] = []
  for (const x of isi) {
    if (typeof x !== 'object' || x === null) continue
    const { teks, waktu } = x as Partial<EntriRiwayat>
    if (typeof teks !== 'string' || teks.trim() === '') continue
    if (typeof waktu !== 'number' || !Number.isFinite(waktu)) continue
    hasil.push({ teks, waktu })
  }
  return hasil.slice(0, BATAS_RIWAYAT)
}

/**
 * Prompt yang baru terkirim masuk ke depan; teks yang sama dipindah, bukan digandakan, jadi
 * riwayat 30 baris tetap berisi 30 prompt berbeda. Yang lama dibuang dari belakang.
 */
export function tambahRiwayat(
  daftar: readonly EntriRiwayat[],
  teks: string,
  sekarang: number,
  batas: number = BATAS_RIWAYAT
): EntriRiwayat[] {
  const isi = teks.trim()
  if (isi === '') return [...daftar]
  return [{ teks: isi, waktu: sekarang }, ...daftar.filter((x) => x.teks !== isi)].slice(
    0,
    Math.max(1, batas)
  )
}

/** Kunci draf yang dibuang lebih dulu saat penyimpanan penuh: yang paling lama, urut naik. */
export function drafTerlama(entri: readonly { kunci: string; waktu: number }[]): string[] {
  return [...entri].sort((a, b) => a.waktu - b.waktu).map((x) => x.kunci)
}

const BULAN_PENDEK = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des'
]

const duaAngka = (n: number): string => String(n).padStart(2, '0')

const awalHari = (ms: number): number => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/**
 * Waktu ringkas untuk riwayat prompt dan penanda draf: "baru saja", "5 mnt lalu", jam hari
 * ini, "kemarin", "3 hari lalu", lalu tanggal.
 */
export function labelWaktu(waktu: number, sekarang: number): string {
  const selisih = Math.max(0, sekarang - waktu)
  if (selisih < 60_000) return 'baru saja'
  if (selisih < 3_600_000) return `${Math.floor(selisih / 60_000)} mnt lalu`
  const t = new Date(waktu)
  const hari = Math.round((awalHari(sekarang) - awalHari(waktu)) / 86_400_000)
  if (hari <= 0) return `${duaAngka(t.getHours())}:${duaAngka(t.getMinutes())}`
  if (hari === 1) return 'kemarin'
  if (hari < 7) return `${hari} hari lalu`
  return `${t.getDate()} ${BULAN_PENDEK[t.getMonth()]}`
}

/**
 * Panah ↑ baru mengambil alih untuk riwayat bila caret di awal baris pertama (tanpa pilihan)
 * dan menu `/` atau `@` sedang tidak terbuka (A02).
 */
export function bolehAmbilRiwayat(
  kursor: number,
  panjangPilihan: number,
  pemicuTerbuka: boolean
): boolean {
  return !pemicuTerbuka && kursor === 0 && panjangPilihan === 0
}

/**
 * Perpindahan pilihan di daftar riwayat. `null` = kembali ke kotak tulis (draf).
 * ↑ dari kotak memilih prompt terbaru lalu naik ke yang lebih lama; ↓ turun dan dari prompt
 * terbaru kembali ke draf; ↓ sekali lagi menutup daftar (`'tutup'`).
 */
export function pindahRiwayat(
  pilih: number | null,
  langkah: 1 | -1,
  jumlah: number
): number | null | 'tutup' {
  if (jumlah <= 0) return null
  if (langkah === 1) return pilih === null ? 0 : Math.min(pilih + 1, jumlah - 1)
  if (pilih === null) return 'tutup'
  return pilih === 0 ? null : pilih - 1
}

/** Apa yang dilakukan satu penekanan Esc di panel chat. */
export type SasaranEsc = 'pemicu' | 'riwayat' | 'kutipan' | 'dialog' | 'hentikan' | 'abaikan'

/**
 * Urutan Esc (A04): lapisan yang terbuka ditutup dulu (menu pemicu, daftar riwayat, popover
 * kutipan A29, dialog atau pratinjau). Baru setelah tidak ada lapisan, agent yang sedang jalan
 * dihentikan.
 */
export function sasaranEsc(s: {
  pemicu: boolean
  riwayat: boolean
  /** Popover "Tambah ke komposer" di balon pesan sedang terbuka (A29). */
  kutipan?: boolean
  dialog: boolean
  jalan: boolean
}): SasaranEsc {
  if (s.pemicu) return 'pemicu'
  if (s.riwayat) return 'riwayat'
  if (s.kutipan === true) return 'kutipan'
  if (s.dialog) return 'dialog'
  return s.jalan ? 'hentikan' : 'abaikan'
}
