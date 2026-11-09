/**
 * Parser murni untuk output `claude -p --output-format stream-json` (NDJSON).
 * Tidak menyentuh proses atau database, jadi gampang dites dengan fixture.
 */

import { pengenalanPesan } from './tipe-sdk'

/** Jenis event Fungu (kolom `event.jenis`). */
export type JenisEvent =
  | 'sistem'
  | 'stream'
  | 'teks'
  | 'thinking'
  | 'tool_use'
  | 'tool_result'
  | 'pesan_user'
  /** Pesan "user" yang disuntikkan CLI sendiri (isi skill yang dipanggil, dsb), bukan ketikan user (T-117). */
  | 'suntikan'
  | 'hasil'
  | 'kuota'
  | 'error'
  /** Pesan CLI yang belum dikenali Fungu: tampil sebagai kartu cadangan (T-122). */
  | 'cli_lain'
  | 'lain'

export interface EventClaude {
  jenis: JenisEvent
  /** Objek JSON mentah dari CLI, apa adanya. */
  mentah: Record<string, unknown>
  /** Terisi kalau event datang dari subagent. */
  parentToolId: string | null
  /** `session_id` kalau ada di baris ini. */
  sessionId: string | null
  /** Model, hanya di `system`/`init`. */
  model: string | null
}

export type HasilParse = { ok: true; event: EventClaude } | { ok: false; baris: string }

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const teks = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** Tipe tiap blok `message.content` (kosong kalau content berupa string biasa). */
function tipeBlok(mentah: Objek): string[] {
  const pesan = mentah.message
  if (!adalahObjek(pesan) || !Array.isArray(pesan.content)) return []
  return pesan.content.map((b) => (adalahObjek(b) && typeof b.type === 'string' ? b.type : ''))
}

function tentukanJenis(mentah: Objek): JenisEvent {
  switch (mentah.type) {
    case 'system':
      // `init` dipakai di balik layar; subtype lain tak ada tampilannya, jadi jadi kartu cadangan.
      return pengenalanPesan(mentah) === 'belum' ? 'cli_lain' : 'sistem'
    case 'stream_event':
      return 'stream'
    case 'result':
      return 'hasil'
    case 'rate_limit_event':
      return 'kuota'
    case 'assistant': {
      const blok = tipeBlok(mentah)
      if (blok.includes('tool_use')) return 'tool_use'
      if (blok.includes('text')) return 'teks'
      if (blok.includes('thinking') || blok.includes('redacted_thinking')) return 'thinking'
      return 'teks'
    }
    case 'user': {
      const blok = tipeBlok(mentah)
      if (blok.includes('tool_result')) return 'tool_result'
      // Ketikan user disimpan Fungu sendiri sebagai `pesan_user` (content string). Pesan "user" yang
      // datang dari aliran CLI berupa blok isi = suntikan CLI, mis. isi skill yang baru dipanggil (T-117).
      return blok.length > 0 ? 'suntikan' : 'pesan_user'
    }
    default:
      return typeof mentah.type === 'string' && pengenalanPesan(mentah) === 'belum'
        ? 'cli_lain'
        : 'lain'
  }
}

/** Satu baris NDJSON → event. Baris kosong, bukan JSON, atau bukan objek → `ok: false`. */
export function parseBaris(baris: string): HasilParse {
  const bersih = baris.trim()
  if (bersih === '') return { ok: false, baris }
  let nilai: unknown
  try {
    nilai = JSON.parse(bersih)
  } catch {
    return { ok: false, baris }
  }
  if (!adalahObjek(nilai)) return { ok: false, baris }

  const init = nilai.type === 'system' && nilai.subtype === 'init'
  return {
    ok: true,
    event: {
      jenis: tentukanJenis(nilai),
      mentah: nilai,
      parentToolId: teks(nilai.parent_tool_use_id),
      sessionId: teks(nilai.session_id),
      model: init ? teks(nilai.model) : null
    }
  }
}

/**
 * Pemecah aliran byte jadi baris utuh. Potongan di tengah baris ditahan sampai
 * `\n` datang; `\r\n` diterima. Panggil `sisa()` saat aliran habis.
 */
export class PemecahBaris {
  private tahan = ''

  masuk(potongan: string): string[] {
    const gabung = this.tahan + potongan
    const bagian = gabung.split('\n')
    this.tahan = bagian.pop() ?? ''
    return bagian.map((b) => (b.endsWith('\r') ? b.slice(0, -1) : b)).filter((b) => b.trim() !== '')
  }

  /** Baris terakhir yang tidak ditutup `\n`, kalau ada. */
  sisa(): string | null {
    const s = this.tahan.trim()
    this.tahan = ''
    return s === '' ? null : s
  }
}
