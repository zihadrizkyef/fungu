/**
 * "Tes" satu provider custom lewat Claude CLI (T-076, K-31): satu permintaan yang hanya bisa
 * dijawab benar kalau model memakai alat `Read` untuk membaca berkas berisi token acak.
 *
 * Kalau token itu muncul di jawaban, gateway meneruskan `tools`. Kalau tidak, lane itu membuang
 * `tools` dan provider ini harus memakai jalur `openai_compat` (atau lane lain).
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { HasilUjiProvider } from '@shared/tipe'
import { bunuhPohonAsli, type ProsesAnak } from './adapter'
import { envProviderCustom } from './env-custom'

/** Token acak di dalam berkas uji. Tidak mungkin ditebak model tanpa membaca berkasnya. */
export const TOKEN_UJI = 'fungu-tes-alat-7f3a91'

/** Nama berkas uji di folder sementara. */
export const BERKAS_UJI = 'catatan.txt'

/** Batas waktu satu uji (ms). CLI yang tidak menjawab sampai sini dianggap gagal. */
export const BATAS_UJI_MS = 150_000

/** Maksimum potongan jawaban/stderr yang dikirim ke UI. */
const BATAS_TEKS = 600

export interface KeluaranUji {
  kode: number | null
  keluaran: string
  galat: string
}

/** Pengganti spawn untuk test. */
export type JalankanUji = (
  perintah: string,
  args: string[],
  opsi: { cwd: string; env: NodeJS.ProcessEnv }
) => Promise<KeluaranUji>

export interface BahanUji {
  baseUrl: string
  kunci: string
  model: string
  konteks?: number | null
  /** Binary CLI; default `claude`. */
  perintah?: string
  /** Batas waktu (ms); default `BATAS_UJI_MS`. */
  batasMs?: number
  jalankanFn?: JalankanUji
}

const potong = (s: string): string => {
  const bersih = s.trim()
  return bersih.length > BATAS_TEKS ? `${bersih.slice(0, BATAS_TEKS)}…` : bersih
}

/** Permintaan yang memaksa pemakaian alat, bukan menjawab dari pengetahuan sendiri. */
export function promptUji(): string {
  return `Baca berkas ${BERKAS_UJI} di folder ini memakai alat Read, lalu sebutkan isinya persis.`
}

/**
 * Argumen CLI untuk uji: `--allowedTools Read` supaya tidak ada permintaan izin yang
 * menggantung, dan `--output-format json` supaya hasilnya satu objek yang mudah dibaca.
 */
export function susunArgumenUji(model: string): string[] {
  return ['-p', promptUji(), '--model', model, '--allowedTools', 'Read', '--output-format', 'json']
}

/**
 * Baca hasil CLI jadi putusan. Token muncul = alat dipakai. Keluar tanpa token tapi tanpa galat =
 * gateway membuang `tools`.
 */
export function bacaHasilUji({ kode, keluaran, galat }: KeluaranUji): HasilUjiProvider {
  const barisTerakhir = keluaran.trim().split('\n').pop() ?? ''
  let data: Record<string, unknown> | null = null
  try {
    const urai: unknown = JSON.parse(barisTerakhir)
    data = typeof urai === 'object' && urai !== null ? (urai as Record<string, unknown>) : null
  } catch {
    // Bukan JSON: mungkin CLI mencetak pesan galat biasa.
  }
  const jawaban = typeof data?.result === 'string' ? data.result.trim() : null

  if (jawaban !== null && jawaban.includes(TOKEN_UJI)) {
    return {
      status: 'siap',
      pesan:
        'Gateway meneruskan alat: berkas uji terbaca lewat tool Read. Provider ini bisa dipakai.',
      jawaban: potong(jawaban)
    }
  }
  if (kode !== 0) {
    const sebab = potong(galat) || (jawaban !== null ? potong(jawaban) : '')
    return {
      status: 'gagal',
      pesan: `CLI gagal menjalankan uji${kode === null ? '' : ` (kode ${kode})`}.${sebab ? ` ${sebab}` : ''}`,
      jawaban: jawaban === null ? null : potong(jawaban)
    }
  }
  if (data === null) {
    return {
      status: 'gagal',
      pesan: `Jawaban CLI tidak dikenali.${keluaran.trim() ? ` ${potong(keluaran)}` : ''}`,
      jawaban: null
    }
  }
  if (data.is_error === true) {
    return {
      status: 'gagal',
      pesan: jawaban === null ? 'CLI melaporkan galat tanpa keterangan.' : potong(jawaban),
      jawaban: jawaban === null ? null : potong(jawaban)
    }
  }
  return {
    status: 'alat_dibuang',
    pesan:
      'Gateway menjawab, tetapi alat Read tidak dipakai — isi berkas uji tidak terbaca. ' +
      'Lane ini kemungkinan membuang tools; pakai jalur “Langsung (OpenAI-compatible)” untuk gateway ini.',
    jawaban: jawaban === null ? null : potong(jawaban)
  }
}

/** Jalankan CLI sungguhan. Anak prosesnya dibunuh beserta turunannya kalau waktu habis. */
function jalankanAsli(batasMs: number): JalankanUji {
  return (perintah, args, opsi) =>
    new Promise<KeluaranUji>((selesai) => {
      const anak = spawn(perintah, args, {
        cwd: opsi.cwd,
        env: opsi.env,
        stdio: 'pipe',
        windowsHide: true
      })
      let keluaran = ''
      let galat = ''
      let sudah = false
      const tutup = (hasil: KeluaranUji): void => {
        if (sudah) return
        sudah = true
        clearTimeout(jam)
        selesai(hasil)
      }
      const jam = setTimeout(() => {
        bunuhPohonAsli(anak as unknown as ProsesAnak)
        tutup({
          kode: null,
          keluaran,
          galat: `${galat}\nUji dihentikan setelah ${Math.round(batasMs / 1000)} detik.`
        })
      }, batasMs)

      anak.stdout.setEncoding('utf8')
      anak.stderr.setEncoding('utf8')
      anak.stdout.on('data', (d: string) => (keluaran += d))
      anak.stderr.on('data', (d: string) => (galat += d))
      anak.on('error', (e: Error) => tutup({ kode: null, keluaran, galat: e.message }))
      anak.on('close', (kode: number | null) => tutup({ kode, keluaran, galat }))
    })
}

/**
 * Uji satu provider: berkas token ditulis di folder sementara, CLI dijalankan dengan env provider
 * (sama persis dengan yang dipakai chat), lalu hasilnya dibaca. Folder selalu dibersihkan.
 */
export async function ujiProvider(bahan: BahanUji): Promise<HasilUjiProvider> {
  const folder = mkdtempSync(join(tmpdir(), 'fungu-uji-'))
  try {
    writeFileSync(join(folder, BERKAS_UJI), `Isi berkas ini: ${TOKEN_UJI}\n`, 'utf8')
    const env = envProviderCustom({
      baseUrl: bahan.baseUrl,
      kunci: bahan.kunci,
      model: bahan.model,
      konteks: bahan.konteks
    })
    const jalankan = bahan.jalankanFn ?? jalankanAsli(bahan.batasMs ?? BATAS_UJI_MS)
    const hasil = await jalankan(bahan.perintah ?? 'claude', susunArgumenUji(bahan.model), {
      cwd: folder,
      env
    })
    return bacaHasilUji(hasil)
  } finally {
    // Windows kadang masih mengunci folder sesaat setelah proses anak keluar; folder sementara
    // yang tersisa tidak berbahaya, jadi pembersihan dibuat best-effort.
    try {
      rmSync(folder, { recursive: true, force: true })
    } catch {
      // biarkan
    }
  }
}
