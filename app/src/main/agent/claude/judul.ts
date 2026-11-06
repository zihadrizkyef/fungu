/**
 * Judul chat otomatis, seperti judul sesi di Claude CLI interaktif (T-094).
 *
 * `claude -p` tidak menulis judul sendiri (yang menulis `ai-title` hanya mode interaktif), jadi
 * Fungu meminta binary `claude` milik user membuatkannya: satu panggilan Haiku singkat, tanpa
 * alat dan tanpa menyimpan sesi. Hanya binary resmi yang dijalankan (K-03).
 */
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { bunuhPohonAsli, type ProsesAnak } from './adapter'

/** Nama chat yang belum diberi judul oleh user; hanya nama seperti ini yang boleh diganti otomatis. */
export const NAMA_CHAT_BAWAAN = ['Chat baru', 'Node baru'] as const

/** Batas waktu menunggu CLI membuat judul (ms). */
export const BATAS_JUDUL_MS = 45_000

/** Panjang maksimum judul yang disimpan. */
export const JUDUL_MAKS = 60

const POTONG_MASUKAN = 600

const potong = (s: string, maks: number): string => (s.length > maks ? `${s.slice(0, maks)}…` : s)

/** Nama ini masih bawaan (user belum menamai sendiri). */
export const namaMasihBawaan = (nama: string): boolean =>
  (NAMA_CHAT_BAWAAN as readonly string[]).includes(nama.trim())

/** Perintah ke CLI: balas hanya dengan judul. Pesan user dan jawaban dipotong supaya murah. */
export function susunPromptJudul(pesanUser: string, jawaban: string | null): string {
  const bagian = [
    'Buat judul singkat (maksimal 6 kata) untuk percakapan ini, dalam bahasa yang sama dengan pesan user.',
    'Balas HANYA dengan judulnya: tanpa tanda kutip, tanpa titik di akhir, tanpa penjelasan.',
    '',
    `Pesan user:\n${potong(pesanUser.trim(), POTONG_MASUKAN)}`
  ]
  if (jawaban && jawaban.trim() !== '') {
    bagian.push('', `Jawaban asisten:\n${potong(jawaban.trim(), POTONG_MASUKAN)}`)
  }
  return bagian.join('\n')
}

/**
 * Rapikan balasan model jadi judul: baris pertama saja, tanpa kutip/markdown/titik akhir,
 * dipotong ke `JUDUL_MAKS`. Kosong → `null`.
 */
export function bersihkanJudul(mentah: string): string | null {
  const baris = mentah.split(/\r?\n/).find((b) => b.trim() !== '')
  if (!baris) return null
  let j = baris
    .trim()
    .replace(/^(judul|title)\s*:\s*/i, '')
    .replace(/^[#>*\-\s]+/, '')
    .replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, '')
    .replace(/[*_`]/g, '')
    .replace(/[.。]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (j === '') return null
  if (j.length > JUDUL_MAKS) j = `${j.slice(0, JUDUL_MAKS - 1).trimEnd()}…`
  return j
}

export type BukaProsesJudul = (perintah: string, args: string[], cwd: string) => ProsesAnak

const bukaAsli: BukaProsesJudul = (perintah, args, cwd) =>
  spawn(perintah, args, { cwd, stdio: 'pipe', windowsHide: true })

export interface OpsiJudul {
  perintah?: string
  batasMs?: number
  bukaFn?: BukaProsesJudul
}

/** Argumen CLI untuk membuat judul: tanpa alat, tanpa menyimpan sesi, model kecil. */
export const ARGUMEN_JUDUL: readonly string[] = [
  '-p',
  '--model',
  'haiku',
  '--output-format',
  'text',
  '--no-session-persistence',
  '--tools',
  ''
]

/** Minta CLI membuat judul. Gagal, lewat batas waktu, atau balasan kosong: `null`. */
export function buatJudulClaude(
  pesanUser: string,
  jawaban: string | null,
  opsi: OpsiJudul = {}
): Promise<string | null> {
  const buka = opsi.bukaFn ?? bukaAsli
  return new Promise((selesai) => {
    let proses: ProsesAnak
    try {
      proses = buka(opsi.perintah ?? 'claude', [...ARGUMEN_JUDUL], tmpdir())
    } catch {
      selesai(null)
      return
    }
    let keluaran = ''
    let tuntas = false
    const akhiri = (hasil: string | null): void => {
      if (tuntas) return
      tuntas = true
      clearTimeout(pewaktu)
      if (hasil === null) bunuhPohonAsli(proses)
      selesai(hasil)
    }
    const pewaktu = setTimeout(() => akhiri(null), opsi.batasMs ?? BATAS_JUDUL_MS)

    proses.stdout.setEncoding('utf8')
    proses.stdout.on('data', (p: string) => {
      keluaran += p
    })
    proses.stderr.on('data', () => undefined)
    proses.on('error', () => akhiri(null))
    proses.on('close', (kode) => akhiri(kode === 0 ? bersihkanJudul(keluaran) : null))
    proses.stdin.on('error', () => undefined)
    proses.stdin.end(susunPromptJudul(pesanUser, jawaban))
  })
}
