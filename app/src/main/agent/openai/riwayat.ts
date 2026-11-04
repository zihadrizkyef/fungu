/**
 * Bangun ulang percakapan untuk `POST /chat/completions` dari riwayat `event` (murni).
 * Dipakai supaya chat `openai_compat` tetap punya konteks setelah aplikasi dibuka lagi.
 */
import type { EventChat } from '@shared/tipe'

export interface PesanApi {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
  tool_call_id?: string
}

const adalahObjek = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const ambil = (s: string): Record<string, unknown> | null => {
  try {
    const nilai: unknown = JSON.parse(s)
    return adalahObjek(nilai) ? nilai : null
  } catch {
    return null
  }
}

/** Blok konten pesan gaya Claude (`message.content` berupa array blok). */
function blok(mentah: Record<string, unknown>): Record<string, unknown>[] {
  const pesan = adalahObjek(mentah.message) ? mentah.message : null
  const isi = pesan?.content
  if (typeof isi === 'string') return [{ type: 'text', text: isi }]
  return Array.isArray(isi) ? isi.filter(adalahObjek) : []
}

/** Batas karakter satu pesan; potongan lama dipangkas supaya permintaan tetap wajar. */
const BATAS_HURUF = 12_000

const potong = (s: string): string => (s.length > BATAS_HURUF ? `${s.slice(0, BATAS_HURUF)}\n…` : s)

/** Jumlah event terakhir yang dipakai; sisanya dianggap konteks lama. */
const BATAS_EVENT = 200

/**
 * Riwayat `event` → daftar pesan API. Teks dan tool call satu giliran digabung jadi satu
 * pesan `assistant`; hasil tool menjadi pesan `tool` dengan `tool_call_id`-nya.
 */
export function susunRiwayat(events: EventChat[]): PesanApi[] {
  const hasil: PesanApi[] = []
  let teksAsisten: string[] = []
  let panggilan: NonNullable<PesanApi['tool_calls']> = []

  const keluarkanAsisten = (): void => {
    if (teksAsisten.length === 0 && panggilan.length === 0) return
    const isi = potong(teksAsisten.join(''))
    hasil.push({
      role: 'assistant',
      content: isi === '' ? null : isi,
      ...(panggilan.length > 0 ? { tool_calls: panggilan } : {})
    })
    teksAsisten = []
    panggilan = []
  }

  for (const e of events.slice(-BATAS_EVENT)) {
    const mentah = ambil(e.isi)
    if (!mentah) continue

    if (e.jenis === 'pesan_user') {
      keluarkanAsisten()
      const bagian = blok(mentah)
      const isi = bagian.map((b) => (typeof b.text === 'string' ? b.text : '')).join('')
      const teks = isi === '' && typeof mentah.content === 'string' ? mentah.content : isi
      if (teks.trim() !== '') hasil.push({ role: 'user', content: potong(teks) })
      continue
    }

    for (const b of blok(mentah)) {
      if (b.type === 'text' && typeof b.text === 'string') {
        teksAsisten.push(b.text)
      } else if (b.type === 'tool_use') {
        panggilan.push({
          id: typeof b.id === 'string' ? b.id : '',
          type: 'function',
          function: {
            name: typeof b.name === 'string' ? b.name : '',
            arguments: JSON.stringify(adalahObjek(b.input) ? b.input : {})
          }
        })
      } else if (b.type === 'tool_result') {
        keluarkanAsisten()
        const isi = b.content
        const teks =
          typeof isi === 'string'
            ? isi
            : Array.isArray(isi)
              ? isi
                  .map((x) => (adalahObjek(x) && typeof x.text === 'string' ? x.text : ''))
                  .join('\n')
              : ''
        hasil.push({
          role: 'tool',
          tool_call_id: typeof b.tool_use_id === 'string' ? b.tool_use_id : '',
          content: potong(teks)
        })
      }
    }
  }
  keluarkanAsisten()

  // Riwayat harus mulai dari pesan user; sisa giliran lama yang terpotong dibuang.
  while (hasil.length > 0 && hasil[0]!.role !== 'user') hasil.shift()
  return hasil
}
