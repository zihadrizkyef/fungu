/**
 * Daftar perintah, skill, dan perintah plugin untuk menu `/` di komposer (T-106).
 *
 * Sumbernya `commands` pada balasan `initialize` CLI (sama dengan yang dikenal `/` di Claude
 * Code), jadi folder skill, plugin terpasang, dan skill proyek tidak dipindai sendiri. CLI
 * dijalankan di folder kerja chat supaya skill proyek ikut terbaca.
 */
import type { PerintahClaude, SubagentClaude } from '@shared/tipe'
import { tanyaInisialisasi, type OpsiDaftarModel } from './daftar-model'

/**
 * Perintah bawaan yang masuk akal dipanggil dari pesan biasa (mode `-p`). Sisanya (`/clear`,
 * `/model`, `/login`, ...) butuh layar interaktif atau bentrok dengan kendali Fungu sendiri.
 */
export const PERINTAH_BAWAAN_BOLEH: readonly string[] = [
  'compact',
  'context',
  'cost',
  'init',
  'review',
  'security-review'
]

const adaTeks = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/** Isi balasan `initialize` (bagian dalam `control_response`), atau `null` untuk baris lain. */
function isiInisialisasi(baris: string): Record<string, unknown> | null {
  let data: unknown
  try {
    data = JSON.parse(baris)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  if ((data as { type?: unknown }).type !== 'control_response') return null
  const luar = (data as { response?: unknown }).response
  if (typeof luar !== 'object' || luar === null) return null
  const isi = (luar as { response?: unknown }).response
  return typeof isi === 'object' && isi !== null ? (isi as Record<string, unknown>) : null
}

function perintahDariIsi(isi: Record<string, unknown>): PerintahClaude[] | null {
  const mentah = isi.commands
  if (!Array.isArray(mentah)) return null

  const hasil: PerintahClaude[] = []
  const dipakai = new Set<string>()
  for (const c of mentah) {
    if (typeof c !== 'object' || c === null) continue
    const r = c as Record<string, unknown>
    if (!adaTeks(r.name) || dipakai.has(r.name)) continue
    const bawaan = r.builtin === true
    if (bawaan && !PERINTAH_BAWAAN_BOLEH.includes(r.name)) continue
    dipakai.add(r.name)
    const titik = r.name.indexOf(':')
    hasil.push({
      nama: r.name,
      deskripsi: adaTeks(r.description) ? r.description : '',
      petunjuk: adaTeks(r.argumentHint) ? r.argumentHint : '',
      grup: bawaan ? 'perintah' : titik > 0 ? 'plugin' : 'skill',
      asal: bawaan ? 'bawaan' : titik > 0 ? r.name.slice(0, titik) : ''
    })
  }
  return hasil
}

/**
 * Subagent dari `agents` pada balasan `initialize` (T-130). Claude CLI mendaftarkan subagent
 * bawaan, subagent pengguna (`~/.claude/agents`), proyek (`.claude/agents`), dan subagent plugin,
 * jadi Fungu tidak memindai foldernya sendiri.
 */
function subagentDariIsi(isi: Record<string, unknown>): SubagentClaude[] | null {
  const mentah = isi.agents
  if (!Array.isArray(mentah)) return null

  const hasil: SubagentClaude[] = []
  const dipakai = new Set<string>()
  for (const a of mentah) {
    if (typeof a !== 'object' || a === null) continue
    const r = a as Record<string, unknown>
    if (!adaTeks(r.name) || dipakai.has(r.name)) continue
    dipakai.add(r.name)
    hasil.push({
      nama: r.name,
      deskripsi: adaTeks(r.description) ? r.description : '',
      model: adaTeks(r.model) ? r.model : ''
    })
  }
  return hasil
}

/** Baris keluaran CLI → daftar menu; baris lain atau bentuk tak dikenal → `null`. */
export function uraiBarisPerintah(baris: string): PerintahClaude[] | null {
  const isi = isiInisialisasi(baris)
  return isi === null ? null : perintahDariIsi(isi)
}

/** Baris keluaran CLI → daftar subagent; baris lain atau bentuk tak dikenal → `null`. */
export function uraiBarisSubagent(baris: string): SubagentClaude[] | null {
  const isi = isiInisialisasi(baris)
  return isi === null ? null : subagentDariIsi(isi)
}

/** Balasan `initialize` memuat `commands` dan `agents` sekaligus: baca sekali untuk keduanya. */
export function uraiBarisPemicu(
  baris: string
): { perintah: PerintahClaude[] | null; subagent: SubagentClaude[] | null } | null {
  const isi = isiInisialisasi(baris)
  if (isi === null) return null
  const perintah = perintahDariIsi(isi)
  const subagent = subagentDariIsi(isi)
  return perintah === null && subagent === null ? null : { perintah, subagent }
}

export function ambilDaftarPerintahClaude(
  folder: string | null,
  opsi: OpsiDaftarModel = {}
): Promise<PerintahClaude[] | null> {
  return tanyaInisialisasi(uraiBarisPerintah, folder ? { ...opsi, cwd: folder } : opsi)
}

export function ambilDaftarSubagentClaude(
  folder: string | null,
  opsi: OpsiDaftarModel = {}
): Promise<SubagentClaude[] | null> {
  return tanyaInisialisasi(uraiBarisSubagent, folder ? { ...opsi, cwd: folder } : opsi)
}

type DaftarPemicu = { perintah: PerintahClaude[] | null; subagent: SubagentClaude[] | null }

const simpanan = new Map<string, Promise<DaftarPemicu | null>>()

/**
 * Cache per folder kerja selama aplikasi hidup; hasil gagal tidak di-cache. Perintah dan subagent
 * datang dari balasan `initialize` yang sama, jadi menu `@` dan `/` tidak menjalankan CLI dua kali.
 */
function muatPemicuClaude(folder: string | null): Promise<DaftarPemicu | null> {
  const kunci = folder ?? ''
  let janji = simpanan.get(kunci)
  if (!janji) {
    janji = tanyaInisialisasi(uraiBarisPemicu, folder ? { cwd: folder } : {}).then((hasil) => {
      if (hasil === null) simpanan.delete(kunci)
      return hasil
    })
    simpanan.set(kunci, janji)
  }
  return janji
}

/** Daftar perintah, skill, dan plugin untuk menu `/` dan `$`. */
export function daftarPerintahClaude(folder: string | null): Promise<PerintahClaude[] | null> {
  return muatPemicuClaude(folder).then((hasil) => hasil?.perintah ?? null)
}

/** Daftar subagent untuk grup Subagent di menu `@`. */
export function daftarSubagentClaude(folder: string | null): Promise<SubagentClaude[] | null> {
  return muatPemicuClaude(folder).then((hasil) => hasil?.subagent ?? null)
}
