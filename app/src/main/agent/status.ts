import type { StatusChat } from '@shared/tipe'
import type { EventClaude } from './claude/parser'

/**
 * Pemetaan kejadian agent → status chat (tabel "Status chat" di ARSITEKTUR.md, K-11).
 * Fungsi murni: tidak menyentuh database. Penerapannya ada di `perubahan-status.ts`.
 */

export type KejadianAgent =
  /** Satu event dari CLI (sudah diurai parser). */
  | { tipe: 'event'; event: EventClaude }
  /** User mengirim pesan (termasuk ke chat yang sudah beres). */
  | { tipe: 'pesan_user' }
  /** Agent meminta izin dan belum dijawab (dipakai alur izin, T-033). */
  | { tipe: 'izin_diminta' }
  /** User sudah menjawab permintaan izin. */
  | { tipe: 'izin_dijawab' }
  /** Proses agent berhenti. */
  | { tipe: 'keluar'; kode: number | null; galat: string | null }

const adalahObjek = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** `result` yang menandakan gagal: `is_error` benar atau subtype `error_*`. */
function hasilGagal(mentah: Record<string, unknown>): boolean {
  return (
    mentah.is_error === true ||
    (typeof mentah.subtype === 'string' && mentah.subtype.startsWith('error'))
  )
}

/** `rate_limit_event` berstatus `rejected` = kuota habis. */
function kuotaHabis(mentah: Record<string, unknown>): boolean {
  const info = mentah.rate_limit_info
  return adalahObjek(info) && info.status === 'rejected'
}

/** Event yang berarti agent sedang bekerja. `sistem`/`kuota`/`error`/`lain` tidak termasuk. */
const EVENT_KERJA = new Set(['stream', 'teks', 'thinking', 'tool_use', 'tool_result'])

/**
 * Status baru untuk `sekarang` setelah `kejadian`, atau `null` kalau tidak berubah.
 *
 * Aturan:
 * - Pesan user → `jalan`, dari status apa pun (termasuk `beres`: chat dibuka lagi).
 * - `beres` hanya dikeluarkan user, dan agent tidak bisa mengubahnya (K-11).
 * - `result` → `nunggu`; kalau gagal → `kendala`.
 * - `butuh_kamu` bertahan sampai izin dijawab, `result`, atau proses berhenti.
 * - `kendala` bertahan sampai pesan user baru atau `result` sukses.
 * - Event `sistem` (mis. `post_turn_summary` setelah `result`) tidak menghidupkan status `nunggu`.
 */
export function petakanStatus(sekarang: StatusChat, kejadian: KejadianAgent): StatusChat | null {
  const ke = tentukan(sekarang, kejadian)
  return ke === sekarang ? null : ke
}

function tentukan(sekarang: StatusChat, kejadian: KejadianAgent): StatusChat {
  if (kejadian.tipe === 'pesan_user') return 'jalan'
  if (sekarang === 'beres') return sekarang

  switch (kejadian.tipe) {
    case 'izin_diminta':
      return 'butuh_kamu'
    case 'izin_dijawab':
      return sekarang === 'butuh_kamu' ? 'jalan' : sekarang
    case 'keluar':
      if (kejadian.galat !== null || (kejadian.kode !== null && kejadian.kode !== 0)) {
        return 'kendala'
      }
      // Keluar normal tanpa `result` (mis. stdin ditutup): giliran user.
      return sekarang === 'jalan' || sekarang === 'butuh_kamu' ? 'nunggu' : sekarang
    case 'event':
      return petakanEvent(sekarang, kejadian.event)
  }
}

function petakanEvent(sekarang: StatusChat, event: EventClaude): StatusChat {
  if (event.jenis === 'hasil') return hasilGagal(event.mentah) ? 'kendala' : 'nunggu'
  // Hanya provider yang melaporkan galat lewat stream-nya (opencode) mengirim `error` ke sini.
  if (event.jenis === 'error') return 'kendala'
  if (event.jenis === 'kuota') return kuotaHabis(event.mentah) ? 'kendala' : sekarang
  if (EVENT_KERJA.has(event.jenis)) {
    return sekarang === 'butuh_kamu' || sekarang === 'kendala' ? sekarang : 'jalan'
  }
  return sekarang
}
