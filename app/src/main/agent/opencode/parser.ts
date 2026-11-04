/**
 * Parser murni untuk output `opencode run --format json` (NDJSON, opencode v2.0.18).
 * Tidak menyentuh proses atau database. Hasilnya berbentuk sama dengan parser Claude
 * (`EventClaude`) supaya pemetaan status (`agent/status.ts`) bisa dipakai bersama.
 */
import type { EventClaude, HasilParse, JenisEvent } from '../claude/parser'

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const teks = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** `step_finish` dengan alasan `tool-calls` berarti agent masih lanjut; alasan lain = giliran selesai. */
function langkahTerakhir(mentah: Objek): boolean {
  const bagian = mentah.part
  if (!adalahObjek(bagian)) return true
  return bagian.reason !== 'tool-calls'
}

function tentukanJenis(mentah: Objek): JenisEvent {
  switch (mentah.type) {
    case 'step_start':
      return 'sistem'
    case 'step_finish':
      return langkahTerakhir(mentah) ? 'hasil' : 'sistem'
    case 'text':
      return 'teks'
    case 'reasoning':
      return 'thinking'
    case 'tool_use':
      return 'tool_use'
    case 'error':
      return 'error'
    default:
      return 'lain'
  }
}

/** Satu baris NDJSON → event. Baris kosong, bukan JSON, atau bukan objek → `ok: false`. */
export function parseBarisOpencode(baris: string): HasilParse {
  const bersih = baris.trim()
  if (bersih === '') return { ok: false, baris }
  let nilai: unknown
  try {
    nilai = JSON.parse(bersih)
  } catch {
    return { ok: false, baris }
  }
  if (!adalahObjek(nilai)) return { ok: false, baris }
  return {
    ok: true,
    event: {
      jenis: tentukanJenis(nilai),
      mentah: nilai,
      parentToolId: null,
      sessionId: teks(nilai.sessionID),
      model: null
    } satisfies EventClaude
  }
}

/** Biaya (USD) dari `step_finish`, atau 0 bila tidak ada. Jumlahkan per langkah untuk satu giliran. */
export function biayaLangkah(mentah: Objek): number {
  if (mentah.type !== 'step_finish' || !adalahObjek(mentah.part)) return 0
  const biaya = mentah.part.cost
  return typeof biaya === 'number' && Number.isFinite(biaya) && biaya > 0 ? biaya : 0
}
