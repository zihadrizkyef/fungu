/**
 * Pengurai pemakaian (biaya + token) dan kuota dari event mentah tiap provider (T-051).
 * Murni: tanpa DB dan tanpa Electron, jadi mudah dites dengan fixture.
 */
import type { JendelaKuota, KuotaClaude } from '@shared/tipe'

type Objek = Record<string, unknown>

export interface PemakaianGiliran {
  /** Biaya USD yang baru terjadi (bukan kumulatif). */
  biaya: number
  token: number
}

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const angka = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** Jumlah nilai angka di `sumber` pada kunci-kunci `kunci`. */
const jumlah = (sumber: unknown, kunci: string[]): number =>
  adalahObjek(sumber) ? kunci.reduce((total, k) => total + angka(sumber[k]), 0) : 0

/**
 * Event `result` Claude. `total_cost_usd` **kumulatif per proses CLI** (diuji: dua giliran di satu
 * proses), jadi biaya giliran = selisih dengan hasil sebelumnya. Proses baru (resume) mulai dari
 * nol lagi: bila total lebih kecil dari sebelumnya, totalnya sendiri yang dipakai.
 * `usage` per giliran; semua jenis token dijumlahkan.
 */
export function pemakaianClaude(
  mentah: Objek,
  kumulatifSebelumnya: number
): (PemakaianGiliran & { kumulatif: number }) | null {
  if (mentah.type !== 'result') return null
  const total = angka(mentah.total_cost_usd)
  const biaya = total >= kumulatifSebelumnya ? total - kumulatifSebelumnya : total
  const token = jumlah(mentah.usage, [
    'input_tokens',
    'output_tokens',
    'cache_creation_input_tokens',
    'cache_read_input_tokens'
  ])
  if (biaya === 0 && token === 0) return null
  return { biaya, token, kumulatif: total }
}

/** `step_finish` opencode: `part.cost` dan `part.tokens` (input, output, reasoning, cache). */
export function pemakaianOpencode(mentah: Objek): PemakaianGiliran | null {
  if (mentah.type !== 'step_finish' || !adalahObjek(mentah.part)) return null
  const { cost, tokens } = mentah.part
  const cache = adalahObjek(tokens) ? tokens.cache : null
  const token = jumlah(tokens, ['input', 'output', 'reasoning']) + jumlah(cache, ['read', 'write'])
  const biaya = angka(cost)
  return biaya === 0 && token === 0 ? null : { biaya, token }
}

/** Baris `result` commandcode: `usage` berisi `inputTokens`, `outputTokens`, dst. Tanpa harga. */
export function pemakaianCommandcode(mentah: Objek): PemakaianGiliran | null {
  if (mentah.type !== 'result') return null
  const token = jumlah(mentah.usage, [
    'inputTokens',
    'outputTokens',
    'cacheReadTokens',
    'cacheWriteTokens'
  ])
  return token === 0 ? null : { biaya: 0, token }
}

function jendela(mentah: unknown): JendelaKuota | null {
  if (!adalahObjek(mentah) || typeof mentah.utilization !== 'number') return null
  const persen = Math.max(0, Math.min(100, Math.round(mentah.utilization * 100)))
  const detik = typeof mentah.resetsAt === 'number' ? mentah.resetsAt : null
  return { persen, reset: detik === null ? null : new Date(detik * 1000).toISOString() }
}

/** `rate_limit_event` Claude → kuota 5 jam dan 7 hari. Null bila tidak ada angka yang dikenali. */
export function kuotaDariEvent(mentah: Objek, diterima: string): KuotaClaude | null {
  const info = mentah.rate_limit_info
  if (!adalahObjek(info)) return null
  const windows = adalahObjek(info.unifiedWindows) ? info.unifiedWindows : {}
  const limaJam = jendela(windows.five_hour)
  const tujuhHari = jendela(windows.seven_day)
  if (limaJam === null && tujuhHari === null) return null
  return {
    status: typeof info.status === 'string' ? info.status : 'allowed',
    limaJam,
    tujuhHari,
    diperbarui: diterima
  }
}
