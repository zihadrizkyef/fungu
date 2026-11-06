/**
 * Aturan buka berkas dari jawaban agent (T-082): path di dalam folder kerja chat saja,
 * dan editor dijalankan dengan argv (tanpa shell). Murni — tidak menyentuh Electron,
 * supaya bisa dites dengan folder sementara.
 */

import fs from 'node:fs'
import path from 'node:path'
import { diDalamFolder } from '@shared/berkas'
import { FolderKerjaError, validasiFolderKerja } from '../agent/folder-kerja'

/** Alasan berkas ditolak; pesannya langsung bisa ditampilkan ke user. */
export class BerkasError extends Error {
  constructor(
    readonly kode: 'folder' | 'di_luar' | 'tidak_ada' | 'bukan_berkas' | 'jalur' | 'gagal',
    pesan: string
  ) {
    super(pesan)
    this.name = 'BerkasError'
  }
}

/** Perintah editor bawaan: buka berkas di VS Code pada baris yang disebut. */
export const PERINTAH_EDITOR_BAWAAN: readonly string[] = ['code', '-g']

/** Token argv yang boleh dipakai sebagai perintah editor (tanpa karakter shell). */
const TOKEN_AMAN = /^[^\s"'`$;&|<>()^*?%!~]+$/

export interface DepBerkas {
  statFn?: (p: string) => { isFile(): boolean } | null
  realpathFn?: (p: string) => string | null
  /** Path nyata di luar folder kerja yang sudah diizinkan user (kunci dari `kunciJalur`). */
  izin?: ReadonlySet<string>
}

/** Kunci perbandingan path izin: `/` dan, di Windows, huruf kecil. */
export function kunciJalur(jalur: string): string {
  const seragam = jalur.replace(/\\/g, '/')
  return process.platform === 'win32' ? seragam.toLowerCase() : seragam
}

const statAsli = (p: string): { isFile(): boolean } | null => {
  try {
    return fs.statSync(p)
  } catch {
    return null
  }
}

const realpathAsli = (p: string): string | null => {
  try {
    return fs.realpathSync.native(p)
  } catch {
    return null
  }
}

/**
 * Perintah editor dari pengaturan user (`"code -g"`, `"cursor -g"`, `"subl"`) jadi argv.
 * Kosong atau mengandung karakter aneh → kembali ke bawaan, bukan menolak membuka berkas.
 */
export function pecahPerintahEditor(teks: unknown): string[] {
  if (typeof teks !== 'string') return [...PERINTAH_EDITOR_BAWAAN]
  const token = teks
    .trim()
    .split(/\s+/)
    .filter((t) => t !== '')
  if (token.length === 0 || token.length > 4) return [...PERINTAH_EDITOR_BAWAAN]
  if (token.some((t) => t.length > 260 || !TOKEN_AMAN.test(t))) return [...PERINTAH_EDITOR_BAWAAN]
  return token
}

/** Argumen berkas terakhir: `path` atau `path:baris` (bentuk yang dimengerti `code -g`). */
export function argumenBerkas(jalur: string, baris: number | null): string {
  return baris === null ? jalur : `${jalur}:${baris}`
}

export interface OpsiCariProgram {
  env?: Record<string, string | undefined>
  ada?: (p: string) => boolean
  /** Anggap PATH-nya milik Windows (pakai PATHEXT, bukan nama polos). */
  windows?: boolean
}

/**
 * Cari program di PATH persis seperti shell Windows, tapi tanpa shell: `code` → `…\bin\code.cmd`.
 * Di Windows nama polos dilewati karena `code` tanpa ekstensi di folder yang sama adalah skrip sh.
 */
export function cariProgram(nama: string, opsi: OpsiCariProgram = {}): string | null {
  if (nama === '') return null
  const ada = opsi.ada ?? ((p: string) => fs.existsSync(p))
  if (/[\\/]/.test(nama)) return ada(nama) ? nama : null
  const env = opsi.env ?? process.env
  const daftarPath = (env['PATH'] ?? env['Path'] ?? '').split(path.delimiter)
  const windows = opsi.windows ?? process.platform === 'win32'
  const ekstensi = windows
    ? (env['PATHEXT'] ?? '.COM;.EXE;.BAT;.CMD').split(';').filter((e) => e !== '')
    : ['']
  for (const dir of daftarPath) {
    if (dir === '') continue
    for (const ext of ekstensi) {
      const calon = path.join(dir, nama + ext)
      if (ada(calon)) return calon
    }
  }
  return null
}

/**
 * `code.cmd` di `bin/` VS Code cuma pembungkus `.bat` — Windows tidak bisa menjalankannya
 * tanpa shell. Yang bisa di-`spawn` adalah `Code.exe` di folder di atasnya, jadi cari
 * `…/code.exe` (tanpa peduli huruf besar/kecil) di induk folder `bin`.
 */
export function exeDariShim(
  shim: string,
  bacaFolder: (p: string) => string[] = bacaFolderAsli
): string | null {
  const ext = path.extname(shim).toLowerCase()
  if (ext !== '.cmd' && ext !== '.bat') return shim
  const dasar = path.basename(shim, ext).toLowerCase()
  const induk = path.dirname(path.dirname(shim))
  for (const isi of bacaFolder(induk)) {
    if (isi.toLowerCase() === `${dasar}.exe`) return path.join(induk, isi)
  }
  return null
}

function bacaFolderAsli(folder: string): string[] {
  try {
    return fs.readdirSync(folder)
  } catch {
    return []
  }
}

/**
 * Path yang boleh dibuka untuk chat ini: relatif diselesaikan terhadap folder kerja chat,
 * absolut diterima bila masih di dalamnya. Berkas harus ada, berupa berkas (bukan folder),
 * dan symlink tidak boleh melarikan diri keluar folder.
 */
export function selesaikanBerkas(
  folderKerja: string | null | undefined,
  jalur: string,
  baris: number | null = null,
  dep: DepBerkas = {}
): { path: string; baris: number | null } {
  // Berkas di luar folder yang sudah diizinkan user lewat kartu "Izinkan" (T-087): hanya
  // path absolut yang persis sama (setelah symlink diselesaikan).
  if (dep.izin !== undefined && dep.izin.size > 0 && path.isAbsolute(jalur.trim())) {
    const luar = path.resolve(jalur.trim())
    const nyata = (dep.realpathFn ?? realpathAsli)(luar)
    const stat = (dep.statFn ?? statAsli)(luar)
    if (nyata !== null && stat?.isFile() && dep.izin.has(kunciJalur(nyata))) {
      return { path: nyata, baris }
    }
  }
  if (!folderKerja) {
    throw new BerkasError(
      'folder',
      'Chat ini belum punya folder kerja, jadi tautan berkas tidak bisa dibuka.'
    )
  }
  let akar: string
  try {
    akar = validasiFolderKerja(folderKerja)
  } catch (e) {
    const pesan = e instanceof FolderKerjaError ? e.message : String(e)
    throw new BerkasError('folder', pesan)
  }

  const mentah = jalur.trim()
  if (mentah === '') throw new BerkasError('jalur', 'Path berkas kosong.')
  const target = path.resolve(akar, mentah)
  if (!diDalamFolder(akar, target)) {
    throw new BerkasError('di_luar', `"${jalur}" di luar folder kerja chat.`)
  }

  const stat = (dep.statFn ?? statAsli)(target)
  if (!stat) throw new BerkasError('tidak_ada', `Berkas "${jalur}" tidak ditemukan.`)
  if (!stat.isFile()) throw new BerkasError('bukan_berkas', `"${jalur}" bukan berkas.`)

  // Symlink bisa menunjuk keluar folder walau namanya di dalam.
  const realpath = dep.realpathFn ?? realpathAsli
  const akarNyata = realpath(akar) ?? akar
  const targetNyata = realpath(target) ?? target
  if (!diDalamFolder(akarNyata, targetNyata)) {
    throw new BerkasError('di_luar', `"${jalur}" di luar folder kerja chat.`)
  }
  return { path: targetNyata, baris }
}
