/**
 * Daftar model Claude dari CLI itu sendiri (sumber yang sama dengan `/model`).
 *
 * `/model` adalah pemilih interaktif, jadi tidak bisa dipanggil dari luar. Datanya didapat lewat
 * permintaan kontrol `initialize` pada mode stream-json: balasannya memuat `models` (nilai untuk
 * `--model`, nama tampil, dan level effort tiap model). Tidak ada login atau token yang disentuh
 * (K-03): hanya binary `claude` milik user yang dijalankan.
 */
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { LEVEL_EFFORT_CLI } from '@shared/konstanta'
import type { ModelClaude } from '@shared/tipe'
import { bunuhPohonAsli, type ProsesAnak } from './adapter'

/** Batas waktu menunggu CLI menjawab (ms). */
export const BATAS_DAFTAR_MODEL_MS = 30_000

const ID_PERMINTAAN = 'daftar-model'

/** Susun satu baris permintaan `initialize` (NDJSON) untuk stdin CLI. */
export function barisInisialisasi(): string {
  return `${JSON.stringify({
    type: 'control_request',
    request_id: ID_PERMINTAAN,
    request: { subtype: 'initialize' }
  })}\n`
}

const adaTeks = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/**
 * Ambil `models` dari satu baris keluaran CLI. Baris lain (hook, sistem) dan bentuk yang tidak
 * dikenal menghasilkan `null`, bukan galat.
 */
export function uraiBarisModel(baris: string): ModelClaude[] | null {
  let data: unknown
  try {
    data = JSON.parse(baris)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const balasan = (data as { type?: unknown; response?: unknown }).response
  if ((data as { type?: unknown }).type !== 'control_response') return null
  if (typeof balasan !== 'object' || balasan === null) return null
  const isi = (balasan as { response?: unknown }).response
  if (typeof isi !== 'object' || isi === null) return null
  const mentah = (isi as { models?: unknown }).models
  if (!Array.isArray(mentah)) return null

  const hasil: ModelClaude[] = []
  for (const m of mentah) {
    if (typeof m !== 'object' || m === null) continue
    const r = m as Record<string, unknown>
    // "default" hanya jalan pintas ke model lain; tidak perlu jadi pilihan sendiri.
    if (!adaTeks(r.value) || r.value === 'default') continue
    const level = Array.isArray(r.supportedEffortLevels)
      ? r.supportedEffortLevels.filter(
          (l): l is string => typeof l === 'string' && LEVEL_EFFORT_CLI.includes(l)
        )
      : []
    hasil.push({
      nilai: r.value,
      label: adaTeks(r.displayName) ? r.displayName : r.value,
      deskripsi: adaTeks(r.description) ? r.description : '',
      effort: r.supportsEffort === true ? level : []
    })
  }
  return hasil.length > 0 ? hasil : null
}

export type BukaProses = (perintah: string, args: string[], cwd: string) => ProsesAnak

const bukaAsli: BukaProses = (perintah, args, cwd) =>
  spawn(perintah, args, { cwd, stdio: 'pipe', windowsHide: true })

export interface OpsiDaftarModel {
  perintah?: string
  batasMs?: number
  bukaFn?: BukaProses
}

/**
 * Kirim permintaan `initialize` ke CLI dan ambil balasan yang dikenali `urai`. Gagal atau lewat
 * batas waktu: `null`. Dipakai daftar model dan daftar perintah (T-106).
 */
export function tanyaInisialisasi<T>(
  urai: (baris: string) => T | null,
  opsi: OpsiDaftarModel & { cwd?: string } = {}
): Promise<T | null> {
  const buka = opsi.bukaFn ?? bukaAsli
  return new Promise((selesai) => {
    let proses: ProsesAnak
    try {
      proses = buka(
        opsi.perintah ?? 'claude',
        ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'],
        opsi.cwd ?? tmpdir()
      )
    } catch {
      selesai(null)
      return
    }
    let sisa = ''
    let tuntas = false
    const akhiri = (hasil: T | null): void => {
      if (tuntas) return
      tuntas = true
      clearTimeout(pewaktu)
      bunuhPohonAsli(proses)
      selesai(hasil)
    }
    const pewaktu = setTimeout(() => akhiri(null), opsi.batasMs ?? BATAS_DAFTAR_MODEL_MS)

    proses.stdout?.on('data', (potongan: Buffer | string) => {
      sisa += potongan.toString()
      const baris = sisa.split('\n')
      sisa = baris.pop() ?? ''
      for (const b of baris) {
        const hasil = urai(b)
        if (hasil) {
          akhiri(hasil)
          return
        }
      }
    })
    proses.on('error', () => akhiri(null))
    proses.on('close', () => akhiri(null))
    proses.stdin?.on('error', () => undefined)
    proses.stdin?.write(barisInisialisasi())
  })
}

/** Tanya CLI. Gagal atau lewat batas waktu: `null` (UI memakai daftar cadangan). */
export function ambilDaftarModelClaude(opsi: OpsiDaftarModel = {}): Promise<ModelClaude[] | null> {
  return tanyaInisialisasi(uraiBarisModel, opsi)
}

let simpanan: Promise<ModelClaude[] | null> | null = null

/** Daftar model dengan cache selama aplikasi hidup; hasil gagal tidak di-cache supaya bisa dicoba lagi. */
export function daftarModelClaude(): Promise<ModelClaude[] | null> {
  if (simpanan === null) {
    simpanan = ambilDaftarModelClaude().then((hasil) => {
      if (hasil === null) simpanan = null
      return hasil
    })
  }
  return simpanan
}
