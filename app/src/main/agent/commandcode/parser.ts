/**
 * Parser murni untuk output `commandcode -p --output-format json` (NDJSON, commandcode v1.47.0).
 * Tidak menyentuh proses atau database. Hasilnya berbentuk sama dengan parser Claude
 * (`EventClaude`) supaya pemetaan status (`agent/status.ts`) bisa dipakai bersama.
 *
 * Bentuk baris: `{"type":"event","event":{"type":…}}` dan satu `{"type":"result",…}` di akhir.
 * Bentuk `run_start`, `run_error`, `run_end`, dan `result` galat-login diambil dari proses asli
 * (belum login). Event lain mengikuti ARSITEKTUR.md (dibaca dari kode CLI), belum direkam asli.
 */
import type { EventClaude, HasilParse, JenisEvent } from '../claude/parser'

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const teks = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** Objek `event` di dalam baris `type: "event"`, atau `null`. */
function isiEvent(mentah: Objek): Objek | null {
  return mentah.type === 'event' && adalahObjek(mentah.event) ? mentah.event : null
}

function jenisEventDalam(tipe: unknown): JenisEvent {
  switch (tipe) {
    case 'text_delta':
      return 'stream'
    case 'message_update':
      return 'teks'
    case 'thinking_start':
    case 'thinking_delta':
    case 'thinking_end':
      return 'thinking'
    case 'tool_queued':
      return 'tool_use'
    case 'tool_completed':
    case 'tool_errored':
    case 'tool_denied':
      return 'tool_result'
    case 'run_error':
      return 'error'
    // `run_end` sengaja `sistem`: penutup giliran adalah baris `result`, dan `run_end` setelah
    // `run_error` tidak boleh menghapus status `kendala`.
    case 'run_start':
    case 'turn_start':
    case 'turn_end':
    case 'message_start':
    case 'model_request_start':
    case 'model_request_end':
    case 'model_trace':
    case 'run_end':
    case 'tool_running':
    case 'subagent_start':
    case 'subagent_stop':
    case 'notice':
    case 'interrupted':
      return 'sistem'
    default:
      return 'lain'
  }
}

function tentukanJenis(mentah: Objek): JenisEvent {
  if (mentah.type === 'result') return 'hasil'
  const dalam = isiEvent(mentah)
  return dalam ? jenisEventDalam(dalam.type) : 'lain'
}

/** `run_end.result.nextState` memuat seluruh riwayat pesan: terlalu besar untuk disimpan per giliran. */
function ringkas(mentah: Objek): Objek {
  const dalam = isiEvent(mentah)
  if (dalam?.type !== 'run_end' || !adalahObjek(dalam.result)) return mentah
  const { nextState, ...hasil } = dalam.result
  const sessionId = adalahObjek(nextState) ? teks(nextState.sessionId) : null
  return {
    ...mentah,
    event: { ...dalam, result: sessionId ? { ...hasil, sessionId } : hasil }
  }
}

function ambilSessionId(mentah: Objek): string | null {
  const langsung = teks(mentah.sessionId)
  if (langsung) return langsung
  const dalam = isiEvent(mentah)
  return dalam ? teks(dalam.sessionId) : null
}

function ambilModel(mentah: Objek): string | null {
  const dalam = isiEvent(mentah)
  return dalam?.type === 'model_request_start' ? teks(dalam.model) : null
}

/** Satu baris NDJSON → event. Baris kosong, bukan JSON, atau bukan objek → `ok: false`. */
export function parseBarisCommandcode(baris: string): HasilParse {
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
      mentah: ringkas(nilai),
      parentToolId: null,
      sessionId: ambilSessionId(nilai),
      model: ambilModel(nilai)
    } satisfies EventClaude
  }
}

/** Teks galat dari `run_error` atau baris `result` berstatus galat, atau `null`. */
export function pesanGalat(mentah: Objek): string | null {
  if (mentah.type === 'result') return teks(mentah.error)
  const dalam = isiEvent(mentah)
  if (dalam?.type !== 'run_error') return null
  return adalahObjek(dalam.error) ? teks(dalam.error.message) : teks(dalam.error)
}

/** Galat yang berarti belum login / token ditolak (401, "Authentication failed", `cmd login`). */
export function galatBelumLogin(pesan: string): boolean {
  return /\b401\b|authentication failed|invalid 'authorization'|\blogin\b/i.test(pesan)
}
