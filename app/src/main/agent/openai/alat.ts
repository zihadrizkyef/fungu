/**
 * Alat yang diberikan ke model pada provider `openai_compat` (T-041):
 * baca berkas, tulis berkas, daftar folder, jalankan perintah — selalu di dalam folder kerja.
 * Alat yang menulis atau menjalankan perintah ditanya dulu ke user (T-033), kecuali mode izin
 * chat mengizinkannya (T-114, lihat `keputusanIzin`).
 */
import { exec } from 'node:child_process'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import type { ModeIzinSesi } from '../mode-izin'

/** Nama alat yang dipakai di `tools` dan di kartu tool UI. */
export const ALAT = ['baca_berkas', 'tulis_berkas', 'daftar_berkas', 'jalankan_perintah'] as const

export type NamaAlat = (typeof ALAT)[number]

/** Batas ukuran isi berkas yang dibaca/ditulis, supaya satu giliran tidak meledak. */
export const BATAS_BERKAS = 200_000

/** Deskripsi alat untuk API (format `tools` OpenAI). */
export function definisiAlat(): unknown[] {
  return [
    {
      type: 'function',
      function: {
        name: 'baca_berkas',
        description: 'Baca isi satu berkas teks di folder kerja.',
        parameters: {
          type: 'object',
          properties: { path: { type: 'string', description: 'Path relatif ke folder kerja' } },
          required: ['path']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'tulis_berkas',
        description:
          'Tulis (menimpa) satu berkas teks di folder kerja. Folder dibuat bila belum ada.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path relatif ke folder kerja' },
            isi: { type: 'string', description: 'Isi lengkap berkas' }
          },
          required: ['path', 'isi']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'daftar_berkas',
        description: 'Lihat isi satu folder di folder kerja.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Path relatif; kosong = folder kerja' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'jalankan_perintah',
        description: 'Jalankan satu perintah shell di folder kerja dan kembalikan keluarannya.',
        parameters: {
          type: 'object',
          properties: { perintah: { type: 'string', description: 'Perintah shell' } },
          required: ['perintah']
        }
      }
    }
  ]
}

/** Hasil satu alat; `galat` = kartu tool tampil gagal, tapi percakapan tetap jalan. */
export interface HasilAlat {
  keluaran: string
  galat: boolean
}

const teks = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Satu panggilan alat dari model, sudah diurai (argumen JSON utuh). */
export interface PanggilanAlat {
  id: string
  nama: string
  masukan: Record<string, unknown>
}

/**
 * Path aman di dalam folder kerja: relatif terhadap `akar`, tidak boleh keluar dari akar.
 * `null` bila path berakhir di luar akar.
 */
export function pathAman(akar: string, path: string): string | null {
  const dasar = resolve(akar)
  const tujuan = isAbsolute(path) ? resolve(path) : resolve(dasar, path)
  const rel = relative(dasar, tujuan)
  if (rel.startsWith('..') || isAbsolute(rel)) return null
  return tujuan
}

/** Ringkasan satu panggilan untuk kartu izin: "Tulis src/a.ts" / "Jalankan: npm test". */
export function ringkasPanggilan(nama: string, masukan: Record<string, unknown>): string {
  const path = teks(masukan.path)
  switch (nama) {
    case 'baca_berkas':
      return `Baca ${path || 'berkas'}`
    case 'tulis_berkas':
      return `Tulis ${path || 'berkas'}`
    case 'daftar_berkas':
      return `Lihat isi folder ${path || 'kerja'}`
    case 'jalankan_perintah':
      return `Jalankan: ${teks(masukan.perintah)}`
    default:
      return nama
  }
}

/** Apakah alat ini mengubah sesuatu di komputer user (jadi perlu izin). */
export function perluIzin(nama: string): boolean {
  return nama === 'tulis_berkas' || nama === 'jalankan_perintah'
}

/** Apa yang harus dilakukan loop Fungu untuk satu panggilan alat. */
export type KeputusanIzin = 'boleh' | 'tanya' | 'tolak'

/**
 * Kebijakan izin loop Fungu menurut mode izin sesi (T-114). Mode sesi sama dengan yang dipakai
 * provider CLI Claude, jadi artinya dibuat sebisa mungkin sama:
 * - `tanya_dulu` (Manual): tulis & perintah ditanya dulu;
 * - `terima_edit` (Accept edits): tulis langsung jalan, perintah tetap ditanya;
 * - `rencana` (Plan): hanya membaca, tulis & perintah ditolak;
 * - `auto` / `bypass`: tanpa tanya. Loop Fungu tidak punya peninjau otomatis, jadi keduanya sama.
 */
export function keputusanIzin(mode: ModeIzinSesi, nama: string): KeputusanIzin {
  if (!perluIzin(nama)) return 'boleh'
  switch (mode) {
    case 'auto':
    case 'bypass':
      return 'boleh'
    case 'terima_edit':
      return nama === 'jalankan_perintah' ? 'tanya' : 'boleh'
    case 'rencana':
      return 'tolak'
    default:
      return 'tanya'
  }
}

/** Jawaban ke model saat mode Plan menolak alat: agent diminta menulis rencana, bukan mengulang. */
export const PESAN_TOLAK_RENCANA =
  'Mode Plan aktif: Fungu tidak mengizinkan menulis berkas atau menjalankan perintah. ' +
  'Jelaskan rencanamu ke user dulu, jangan ulangi alat ini.'

/** Detail yang ditampilkan di kartu izin: isi berkas atau perintahnya. */
export function detailPanggilan(nama: string, masukan: Record<string, unknown>): string | null {
  if (nama === 'jalankan_perintah') return teks(masukan.perintah)
  if (nama === 'tulis_berkas') {
    const isi = teks(masukan.isi)
    return `${teks(masukan.path)}\n\n${isi.length > 3000 ? `${isi.slice(0, 3000)}\n…` : isi}`
  }
  return null
}

/** Batas waktu satu perintah shell. */
const BATAS_WAKTU = 120_000

/** Batas keluaran perintah yang dikirim balik ke model. */
const BATAS_KELUARAN = 20_000

const potong = (s: string): string =>
  s.length > BATAS_KELUARAN ? `${s.slice(0, BATAS_KELUARAN)}\n… (dipotong)` : s

/** Jalankan satu perintah di folder kerja lewat shell sistem. */
function jalankanShell(perintah: string, cwd: string): Promise<HasilAlat> {
  return new Promise<HasilAlat>((selesai) => {
    exec(
      perintah,
      { cwd, timeout: BATAS_WAKTU, maxBuffer: 4 * 1024 * 1024, windowsHide: true },
      (galat, stdout, stderr) => {
        const keluar = `${stdout}${stderr}`.trim()
        if (galat) {
          selesai({
            keluaran: potong(keluar === '' ? `Perintah gagal: ${galat.message}` : keluar),
            galat: true
          })
          return
        }
        selesai({ keluaran: potong(keluar === '' ? '(tidak ada keluaran)' : keluar), galat: false })
      }
    )
  })
}

/**
 * Jalankan satu alat di dalam `folderKerja`. Folder kosong = chat ini belum punya folder kerja:
 * alat yang menyentuh berkas ditolak dengan pesan jelas, bukan jalan di folder asal-asalan (K-20).
 */
export async function jalankanAlat(
  nama: string,
  masukan: Record<string, unknown>,
  folderKerja: string | null
): Promise<HasilAlat> {
  const path = teks(masukan.path)
  if (folderKerja === null) {
    return {
      keluaran: 'Chat ini belum punya folder kerja. Atur folder di grupnya dulu.',
      galat: true
    }
  }
  if (nama === 'jalankan_perintah') {
    const perintah = teks(masukan.perintah).trim()
    if (perintah === '') return { keluaran: 'Perintah kosong.', galat: true }
    return jalankanShell(perintah, folderKerja)
  }
  const tujuan = pathAman(folderKerja, path === '' ? '.' : path)
  if (tujuan === null) {
    return {
      keluaran: `Path “${path}” berada di luar folder kerja, jadi tidak dijalankan.`,
      galat: true
    }
  }
  try {
    switch (nama) {
      case 'baca_berkas': {
        const isi = await readFile(tujuan, 'utf8')
        return {
          keluaran: potong(isi === '' ? '(berkas kosong)' : isi),
          galat: false
        }
      }
      case 'tulis_berkas': {
        const isi = teks(masukan.isi)
        if (isi.length > BATAS_BERKAS) {
          return { keluaran: `Isi berkas terlalu besar (maks ${BATAS_BERKAS} huruf).`, galat: true }
        }
        await mkdir(dirname(tujuan), { recursive: true })
        await writeFile(tujuan, isi, 'utf8')
        return { keluaran: `Tersimpan: ${path}`, galat: false }
      }
      case 'daftar_berkas': {
        const isi = await readdir(tujuan, { withFileTypes: true })
        const baris: string[] = []
        for (const b of isi.slice(0, 500)) {
          const penanda = b.isDirectory() ? `${b.name}${sep}` : b.name
          baris.push(penanda)
        }
        return { keluaran: baris.length === 0 ? '(folder kosong)' : baris.join('\n'), galat: false }
      }
      default:
        return { keluaran: `Alat “${nama}” tidak dikenal.`, galat: true }
    }
  } catch (galat) {
    return { keluaran: galat instanceof Error ? galat.message : String(galat), galat: true }
  }
}
