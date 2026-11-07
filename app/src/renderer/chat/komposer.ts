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
      ? katalog.map((m) => ({ nilai: m.nilai, label: m.label }))
      : MODEL_CLAUDE.map((m) => ({ nilai: m.nilai, label: m.label }))
    const dipakai = sekarang ?? modelBawaan(p)
    if (dipakai !== null && !daftar.some((m) => m.nilai === dipakai)) {
      daftar.unshift({ nilai: dipakai, label: labelModel(dipakai) })
    }
    return daftar
  }
  return p.model.map((m) => ({ nilai: m.nama, label: m.nama }))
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
 * Enter kirim, Shift+Enter baris baru. Saat agent jalan: Enter antre, Ctrl+Enter sisipkan
 * (kalau provider tidak bisa menyisipkan, Ctrl+Enter ikut mengantre).
 */
export function aksiEnter(
  tombol: { shift: boolean; ctrl: boolean },
  jalan: boolean,
  sisipBisa: boolean
): AksiEnter {
  if (tombol.shift) return 'baris'
  if (!jalan) return 'kirim'
  return tombol.ctrl && sisipBisa ? 'sisip' : 'antre'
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
