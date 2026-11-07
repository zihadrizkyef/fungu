import type { Node } from '@shared/tipe'
import { daftarEvent } from '../db/event-repo'
import { ambilNode, ubahNode } from '../db/node-repo'
import { ambilProvider } from '../db/provider-repo'
import { ambilSesi } from '../db/sesi-repo'
import { padaEventBaru, type EventLive } from './arus-event'
import { buatJudulClaude, namaMasihBawaan } from './claude/judul'

export interface OpsiJudulOtomatis {
  /** Dipanggil setelah nama chat diganti (untuk menyiarkannya ke jendela). */
  padaBerubah: (node: Node) => void
  /** Pengganti pembuat judul (dipakai test). */
  buat?: (pesanUser: string, jawaban: string | null) => Promise<string | null>
}

const objek = (nilai: unknown): Record<string, unknown> | null =>
  typeof nilai === 'object' && nilai !== null ? (nilai as Record<string, unknown>) : null

function jsonAtauNull(isi: string): Record<string, unknown> | null {
  try {
    return objek(JSON.parse(isi))
  } catch {
    return null
  }
}

/** Teks pesan user dari isi event `pesan_user` (bentuk Claude: `message.content`; cadangan: `text`). */
export function teksPesanUser(isi: string): string | null {
  const d = jsonAtauNull(isi)
  if (!d) return null
  const pesan = objek(d.message)
  const teks = pesan?.content ?? d.text
  return typeof teks === 'string' && teks.trim() !== '' ? teks : null
}

/** Teks jawaban dari isi event `hasil`; `null` bila giliran itu galat atau tanpa teks. */
export function teksHasil(isi: string): string | null {
  const d = jsonAtauNull(isi)
  if (!d || d.is_error === true) return null
  return typeof d.result === 'string' ? d.result : ''
}

/** Event pertama yang menandai agent sudah mulai bekerja (jawaban belum tentu selesai). */
const JENIS_MULAI_KERJA = new Set(['teks', 'thinking', 'tool_use'])

/**
 * Beri judul otomatis pada chat Claude yang namanya masih bawaan, begitu agent mulai bekerja
 * di giliran pertamanya (T-094, T-106), seperti Claude CLI interaktif: tidak menunggu jawaban
 * selesai. Judul dibuat dari pesan user; kalau giliran sudah selesai, jawabannya ikut dipakai.
 * Nama yang sudah diketik user tidak pernah diganti. Gagal membuat judul dibiarkan diam: nama
 * lama tetap, dan dicoba lagi sekali di giliran berikutnya (bukan di tiap event).
 * Mengembalikan fungsi berhenti.
 */
export function pasangJudulOtomatis(opsi: OpsiJudulOtomatis): () => void {
  const buat = opsi.buat ?? ((p, j) => buatJudulClaude(p, j))
  const berjalan = new Set<number>()
  const sudahDicoba = new Set<number>()

  const tangani = async (e: EventLive): Promise<void> => {
    const node = ambilNode(e.nodeId)
    if (!node || node.jenis !== 'chat' || !namaMasihBawaan(node.nama)) return
    const sesi = ambilSesi(e.nodeId)
    const jenis = sesi ? ambilProvider(sesi.provider_id)?.jenis : undefined
    if (jenis !== 'cli_claude') return
    const jawaban = e.jenis === 'hasil' ? teksHasil(e.isi) : null
    if (e.jenis === 'hasil' && jawaban === null) return

    const pesan = daftarEvent(e.nodeId, { batas: 50 })
      .filter((x) => x.jenis === 'pesan_user')
      .map((x) => teksPesanUser(x.isi))
      .find((t) => t !== null)
    if (!pesan) return

    const judul = await buat(pesan, jawaban)
    if (!judul) return
    // Cek lagi: user bisa saja menamai chat ini selama judul dibuat.
    const sekarang = ambilNode(e.nodeId)
    if (!sekarang || !namaMasihBawaan(sekarang.nama)) return
    opsi.padaBerubah(ubahNode(e.nodeId, { nama: judul }))
  }

  return padaEventBaru((e) => {
    const akhirGiliran = e.jenis === 'hasil'
    if (!akhirGiliran && !JENIS_MULAI_KERJA.has(e.jenis)) return
    if (berjalan.has(e.nodeId)) return
    // Satu percobaan per giliran: event kerja berikutnya tidak memanggil CLI lagi.
    if (sudahDicoba.has(e.nodeId)) {
      if (akhirGiliran) sudahDicoba.delete(e.nodeId)
      return
    }
    if (!akhirGiliran) sudahDicoba.add(e.nodeId)
    berjalan.add(e.nodeId)
    void tangani(e)
      .catch(() => undefined)
      .finally(() => berjalan.delete(e.nodeId))
  })
}
