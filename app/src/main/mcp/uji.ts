/**
 * "Tes koneksi" server MCP (T-140, GAP-FITUR D03): bukan cek port, tapi benar-benar
 * menyambung, menyapa lewat `initialize`, lalu menanyakan `tools/list` — sama seperti yang
 * akan dilakukan `claude` saat server dipakai.
 *
 * Dua jenis sambungan:
 * - `stdio`: jalankan perintah server, bicara JSON-RPC baris-per-baris lewat stdin/stdout.
 * - `http`: POST JSON-RPC ke URL server, jawabannya JSON biasa atau SSE (`text/event-stream`).
 *
 * Semua I/O bisa diganti lewat opsi, jadi bisa dites tanpa proses atau jaringan sungguhan.
 */

import { spawn } from 'node:child_process'
import type { HasilUjiMcp } from '@shared/tipe'
import type { EntriMcp } from './konfig'

/** Versi protokol yang kita iklankan; server boleh menjawab versi lain. */
export const PROTOKOL_MCP = '2025-06-18'

/** Batas waktu satu tes (sambungan + daftar tool). */
export const BATAS_UJI_MS = 20_000

/** Batas panjang pesan galat yang disimpan/ditampilkan. */
const BATAS_PESAN = 600

export interface ProsesUji {
  stdin: {
    write(teks: string): boolean
    end(): void
    on(kejadian: 'error', fn: () => void): unknown
  }
  stdout: {
    setEncoding(enc: BufferEncoding): void
    on(kejadian: 'data', fn: (p: string) => void): unknown
  }
  stderr: {
    setEncoding(enc: BufferEncoding): void
    on(kejadian: 'data', fn: (p: string) => void): unknown
  }
  on(kejadian: 'error', fn: (galat: Error) => void): unknown
  on(kejadian: 'close', fn: (kode: number | null) => void): unknown
  kill(): boolean
}

export interface OpsiUjiMcp {
  /** Nama server, dipakai sebagai awalan nama tool. */
  nama: string
  entri: EntriMcp
  batasMs?: number
  spawnFn?: (
    perintah: string,
    args: string[],
    opsi: { env?: NodeJS.ProcessEnv; windowsHide?: boolean }
  ) => ProsesUji
  fetchFn?: typeof fetch
}

const potong = (teks: string): string =>
  teks.length > BATAS_PESAN ? `${teks.slice(0, BATAS_PESAN)}…` : teks

/** Pesan galat yang enak dibaca: baris terakhir stderr biasanya yang paling berguna. */
export function ringkasGalat(teks: string): string {
  const baris = teks
    .split(/\r?\n/)
    .map((b) => b.trim())
    .filter((b) => b !== '')
  if (baris.length === 0) return ''
  return potong(baris.slice(-3).join(' · '))
}

function alatBernama(nama: string, alat: unknown): string[] {
  if (!Array.isArray(alat)) return []
  const hasil: string[] = []
  for (const a of alat) {
    if (typeof a !== 'object' || a === null) continue
    const namaAlat = (a as { name?: unknown }).name
    if (typeof namaAlat === 'string' && namaAlat !== '') hasil.push(`mcp__${nama}__${namaAlat}`)
  }
  return hasil
}

interface JawabanRpc {
  id?: number | string
  result?: unknown
  error?: { message?: unknown; code?: unknown }
}

function pesanRpc(j: JawabanRpc): string | null {
  if (typeof j.error !== 'object' || j.error === null) return null
  const pesan = typeof j.error.message === 'string' ? j.error.message : 'galat tanpa pesan'
  return `Server menolak permintaan: ${pesan}`
}

/** `tools/list` bisa berhalaman; ikuti `nextCursor` sampai habis (maksimal 5 putaran). */
async function ambilAlat(
  nama: string,
  kirim: (method: string, params?: unknown) => Promise<JawabanRpc>
): Promise<string[]> {
  const hasil: string[] = []
  let kursor: string | null = null
  for (let putaran = 0; putaran < 5; putaran++) {
    const jawab = await kirim('tools/list', kursor === null ? {} : { cursor: kursor })
    const galat = pesanRpc(jawab)
    if (galat !== null) throw new Error(galat)
    const hasilObj = jawab.result as { tools?: unknown; nextCursor?: unknown } | undefined
    hasil.push(...alatBernama(nama, hasilObj?.tools))
    const lanjut = hasilObj?.nextCursor
    if (typeof lanjut !== 'string' || lanjut === '') break
    kursor = lanjut
  }
  return hasil
}

/** Bagian isi jawaban yang berguna untuk pesan galat saat server menjawab bukan JSON. */
function cuplikTeks(teks: string): string {
  return ringkasGalat(teks) || potong(teks)
}

/** Satu baris JSON-RPC dari server SSE: ambil pesan `data:` terakhir yang punya id sama. */
export function dariSse(isi: string, id: number): JawabanRpc | null {
  let ketemu: JawabanRpc | null = null
  for (const baris of isi.split(/\r?\n/)) {
    const cocok = /^data:\s*(.*)$/.exec(baris)
    if (!cocok) continue
    const data = cocok[1].trim()
    if (data === '' || data === '[DONE]') continue
    try {
      const j = JSON.parse(data) as JawabanRpc
      if (j.id === id) ketemu = j
    } catch {
      // baris yang bukan JSON (komentar SSE) diabaikan
    }
  }
  return ketemu
}

async function ujiHttp(
  opsi: OpsiUjiMcp,
  entri: Extract<EntriMcp, { type: 'http' }>
): Promise<HasilUjiMcp> {
  const fetchFn = opsi.fetchFn ?? fetch
  const batas = opsi.batasMs ?? BATAS_UJI_MS
  const mulai = Date.now()
  let sesi: string | null = null
  const kepala = (): Record<string, string> => ({
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    ...(sesi === null ? {} : { 'mcp-session-id': sesi })
  })

  const kirim = async (id: number, method: string, params?: unknown): Promise<JawabanRpc> => {
    const sisa = Math.max(1000, batas - (Date.now() - mulai))
    const jawab = await fetchFn(entri.url, {
      method: 'POST',
      headers: kepala(),
      body: JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        ...(params === undefined ? {} : { params })
      }),
      signal: AbortSignal.timeout(sisa)
    })
    const idSesi = jawab.headers.get('mcp-session-id')
    if (idSesi !== null && idSesi !== '') sesi = idSesi
    const teks = await jawab.text()
    if (!jawab.ok) {
      throw new Error(`HTTP ${jawab.status}${teks === '' ? '' : ` · ${cuplikTeks(teks)}`}`)
    }
    const jenis = jawab.headers.get('content-type') ?? ''
    if (jenis.includes('text/event-stream')) {
      const j = dariSse(teks, id)
      if (j === null) throw new Error('Server menjawab SSE tanpa balasan untuk permintaan ini.')
      return j
    }
    try {
      const j = JSON.parse(teks) as JawabanRpc
      return j
    } catch {
      throw new Error(`Jawaban bukan JSON: ${cuplikTeks(teks)}`)
    }
  }

  const sapaan = await kirim(1, 'initialize', {
    protocolVersion: PROTOKOL_MCP,
    capabilities: {},
    clientInfo: { name: 'Fungu', version: '0.1.0' }
  })
  const galatSapaan = pesanRpc(sapaan)
  if (galatSapaan !== null) throw new Error(galatSapaan)
  const protokol =
    typeof (sapaan.result as { protocolVersion?: unknown } | undefined)?.protocolVersion ===
    'string'
      ? String((sapaan.result as { protocolVersion: string }).protocolVersion)
      : null

  // Notifikasi tidak perlu jawaban; kalau server menolak, jangan gagalkan tes karenanya.
  try {
    await fetchFn(entri.url, {
      method: 'POST',
      headers: kepala(),
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      signal: AbortSignal.timeout(Math.max(1000, batas - (Date.now() - mulai)))
    })
  } catch {
    // diabaikan: server yang tidak mau notifikasi tetap bisa menjawab tools/list
  }

  let nomor = 2
  const alat = await ambilAlat(opsi.nama, (method, params) => kirim(++nomor, method, params))
  return { ok: true, lama_ms: Date.now() - mulai, protokol, alat, pesan: null }
}

async function ujiStdio(
  opsi: OpsiUjiMcp,
  entri: Extract<EntriMcp, { command: string }>
): Promise<HasilUjiMcp> {
  const batas = opsi.batasMs ?? BATAS_UJI_MS
  const mulai = Date.now()
  const jalankan =
    opsi.spawnFn ??
    ((perintah: string, args: string[], o: { env?: NodeJS.ProcessEnv; windowsHide?: boolean }) =>
      spawn(perintah, args, { ...o, stdio: ['pipe', 'pipe', 'pipe'] }) as unknown as ProsesUji)

  const anak = jalankan(entri.command, entri.args, {
    env: { ...process.env, ...(entri.env ?? {}) },
    windowsHide: true
  })
  anak.stdout.setEncoding('utf8')
  anak.stderr.setEncoding('utf8')
  anak.stdin.on('error', () => {})

  let stderr = ''
  anak.stderr.on('data', (p: string) => {
    stderr = (stderr + p).slice(-2000)
  })

  interface Tunggu {
    selesai(j: JawabanRpc): void
    gagal(e: Error): void
    pengawas: ReturnType<typeof setTimeout>
  }
  const menunggu = new Map<number, Tunggu>()
  let sisaBaris = ''
  anak.stdout.on('data', (p: string) => {
    sisaBaris += p
    const baris = sisaBaris.split(/\r?\n/)
    sisaBaris = baris.pop() ?? ''
    for (const b of baris) {
      const teks = b.trim()
      if (teks === '') continue
      try {
        const j = JSON.parse(teks) as JawabanRpc
        if (typeof j.id === 'number') menunggu.get(j.id)?.selesai(j)
      } catch {
        // baris yang bukan JSON (mis. log server) diabaikan
      }
    }
  })

  let mati: string | null = null
  /** Proses mati di tengah jalan: semua permintaan yang masih menunggu digagalkan. */
  const tandaiMati = (sebab: string): void => {
    if (mati !== null) return
    mati = sebab
    for (const [id, t] of menunggu) {
      clearTimeout(t.pengawas)
      menunggu.delete(id)
      t.gagal(new Error(sebab))
    }
  }
  anak.on('error', (galat: Error) => {
    tandaiMati(galat.message)
  })
  anak.on('close', (kode: number | null) => {
    tandaiMati(
      `Server berhenti (kode ${kode ?? 'tidak diketahui'})${stderr === '' ? '' : ` · ${ringkasGalat(stderr)}`}`
    )
  })

  const kirim = (id: number, method: string, params?: unknown): Promise<JawabanRpc> =>
    new Promise<JawabanRpc>((selesai, gagal) => {
      if (mati !== null) return gagal(new Error(mati))
      const sisa = Math.max(1000, batas - (Date.now() - mulai))
      const pengawas = setTimeout(() => {
        menunggu.delete(id)
        gagal(
          new Error(`Tidak ada jawaban untuk “${method}” dalam ${Math.round(sisa / 1000)} dtk.`)
        )
      }, sisa)
      menunggu.set(id, {
        pengawas,
        selesai: (j) => {
          clearTimeout(pengawas)
          menunggu.delete(id)
          selesai(j)
        },
        gagal: (e) => {
          clearTimeout(pengawas)
          menunggu.delete(id)
          gagal(e)
        }
      })
      anak.stdin.write(
        `${JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) })}\n`
      )
    })

  try {
    const sapaan = await kirim(1, 'initialize', {
      protocolVersion: PROTOKOL_MCP,
      capabilities: {},
      clientInfo: { name: 'Fungu', version: '0.1.0' }
    })
    const galatSapaan = pesanRpc(sapaan)
    if (galatSapaan !== null) throw new Error(galatSapaan)
    const protokol =
      typeof (sapaan.result as { protocolVersion?: unknown } | undefined)?.protocolVersion ===
      'string'
        ? String((sapaan.result as { protocolVersion: string }).protocolVersion)
        : null
    anak.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)
    let nomor = 1
    const alat = await ambilAlat(opsi.nama, (method, params) => kirim(++nomor, method, params))
    return { ok: true, lama_ms: Date.now() - mulai, protokol, alat, pesan: null }
  } finally {
    try {
      anak.stdin.end()
    } catch {
      // sudah tertutup
    }
    anak.kill()
  }
}

/** Jalankan tes; tidak pernah melempar galat — kegagalan jadi `ok: false` + pesan. */
export async function ujiMcp(opsi: OpsiUjiMcp): Promise<HasilUjiMcp> {
  const mulai = Date.now()
  try {
    if ('type' in opsi.entri) return await ujiHttp(opsi, opsi.entri)
    return await ujiStdio(opsi, opsi.entri)
  } catch (galat) {
    const pesan =
      galat instanceof Error
        ? galat.name === 'TimeoutError' || galat.name === 'AbortError'
          ? 'Server tidak menjawab sampai batas waktu.'
          : galat.message
        : String(galat)
    return {
      ok: false,
      lama_ms: Date.now() - mulai,
      protokol: null,
      alat: [],
      pesan: potong(pesan)
    }
  }
}
