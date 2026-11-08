/**
 * Daftar perintah, skill, dan perintah plugin untuk menu `/` di komposer (T-106).
 *
 * Sumbernya `commands` pada balasan `initialize` CLI (sama dengan yang dikenal `/` di Claude
 * Code), jadi folder skill, plugin terpasang, dan skill proyek tidak dipindai sendiri. CLI
 * dijalankan di folder kerja chat supaya skill proyek ikut terbaca.
 */
import type { PerintahClaude } from '@shared/tipe'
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

/** Baris keluaran CLI → daftar menu; baris lain atau bentuk tak dikenal → `null`. */
export function uraiBarisPerintah(baris: string): PerintahClaude[] | null {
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
  if (typeof isi !== 'object' || isi === null) return null
  const mentah = (isi as { commands?: unknown }).commands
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

export function ambilDaftarPerintahClaude(
  folder: string | null,
  opsi: OpsiDaftarModel = {}
): Promise<PerintahClaude[] | null> {
  return tanyaInisialisasi(uraiBarisPerintah, folder ? { ...opsi, cwd: folder } : opsi)
}

const simpanan = new Map<string, Promise<PerintahClaude[] | null>>()

/** Cache per folder kerja selama aplikasi hidup; hasil gagal tidak di-cache. */
export function daftarPerintahClaude(folder: string | null): Promise<PerintahClaude[] | null> {
  const kunci = folder ?? ''
  let janji = simpanan.get(kunci)
  if (!janji) {
    janji = ambilDaftarPerintahClaude(folder).then((hasil) => {
      if (hasil === null) simpanan.delete(kunci)
      return hasil
    })
    simpanan.set(kunci, janji)
  }
  return janji
}
