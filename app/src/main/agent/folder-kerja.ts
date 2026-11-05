import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { folderEfektif } from '../db/node-repo'
import { ambilSesi, ubahSesi } from '../db/sesi-repo'
import { akarRepo, buatWorktree, jalankanGitAsli, type JalankanGit } from './git'

/** Alasan folder ditolak; teksnya langsung bisa ditampilkan ke user. */
export class FolderKerjaError extends Error {
  constructor(
    readonly kode: 'tidak_ada' | 'bukan_folder' | 'tidak_aman' | 'bukan_repo' | 'worktree_gagal',
    pesan: string
  ) {
    super(pesan)
    this.name = 'FolderKerjaError'
  }
}

/** Ketergantungan yang bisa diganti di test. */
export interface DepFolder {
  statFn?: (p: string) => { isDirectory(): boolean } | null
  /** Folder yang tidak boleh dijadikan folder kerja (selain akar disk). */
  terlarang?: string[]
  git?: JalankanGit
}

const statAsli = (p: string): { isDirectory(): boolean } | null => {
  try {
    return fs.statSync(p)
  } catch {
    return null
  }
}

/** Folder rumah dan folder sistem: terlalu luas untuk agent yang bisa menulis file. */
export function folderTerlarangBawaan(): string[] {
  const env = process.env
  return [
    os.homedir(),
    env.SystemRoot,
    env.ProgramFiles,
    env['ProgramFiles(x86)'],
    env.ProgramData
  ].filter((p): p is string => Boolean(p))
}

const samaPath = (a: string, b: string): boolean =>
  path.relative(a.toLowerCase(), b.toLowerCase()) === ''

/**
 * Pastikan `folder` boleh dipakai sebagai folder kerja: path absolut, ada, berupa folder,
 * bukan akar disk, dan bukan folder rumah/sistem itu sendiri. Mengembalikan path yang sudah dinormalkan.
 */
export function validasiFolderKerja(folder: string, dep: DepFolder = {}): string {
  if (!path.isAbsolute(folder)) {
    throw new FolderKerjaError('tidak_aman', `Folder kerja harus path lengkap, bukan "${folder}".`)
  }
  const p = path.resolve(folder)
  if (path.parse(p).root === p) {
    throw new FolderKerjaError('tidak_aman', 'Folder kerja tidak boleh berupa akar disk.')
  }
  const terlarang = dep.terlarang ?? folderTerlarangBawaan()
  if (terlarang.some((t) => samaPath(path.resolve(t), p))) {
    throw new FolderKerjaError(
      'tidak_aman',
      `Folder "${p}" terlalu luas untuk dijadikan folder kerja.`
    )
  }
  const st = (dep.statFn ?? statAsli)(p)
  if (!st) throw new FolderKerjaError('tidak_ada', `Folder kerja "${p}" tidak ditemukan.`)
  if (!st.isDirectory()) throw new FolderKerjaError('bukan_folder', `"${p}" bukan folder.`)
  return p
}

/**
 * Folder kerja chat dari `node_folder` (milik sendiri atau induk terdekat), sudah divalidasi.
 * `null` kalau tidak ada satu pun node di atasnya yang punya folder kerja.
 */
export function tentukanFolderKerja(nodeId: number, dep: DepFolder = {}): string | null {
  const folder = folderEfektif(nodeId)
  return folder === null ? null : validasiFolderKerja(folder, dep)
}

export interface OpsiSiapkan extends DepFolder {
  /** Pakai git worktree khusus untuk chat ini (dibuat bila belum ada). */
  pakaiWorktree?: boolean
}

/**
 * Siapkan `cwd` untuk menjalankan agent chat ini.
 * - Chat yang sudah punya `sesi.worktree` memakainya lagi (resume CLI butuh folder yang sama).
 * - `pakaiWorktree`: buat worktree di folder kerja (harus repo git) dan simpan ke `sesi.worktree`.
 * - `null` bila chat tidak punya folder kerja sama sekali; pemanggil yang memutuskan.
 */
export async function siapkanFolderKerja(
  nodeId: number,
  opsi: OpsiSiapkan = {}
): Promise<string | null> {
  const sesi = ambilSesi(nodeId)
  if (sesi?.worktree) return validasiFolderKerja(sesi.worktree, opsi)

  const folder = tentukanFolderKerja(nodeId, opsi)
  if (folder === null || !opsi.pakaiWorktree) return folder

  const git = opsi.git ?? jalankanGitAsli
  const akar = await akarRepo(folder, git)
  if (!akar) {
    throw new FolderKerjaError(
      'bukan_repo',
      `"${folder}" bukan repo git, worktree tidak bisa dibuat.`
    )
  }
  let lokasi: string
  try {
    lokasi = await buatWorktree(akar, nodeId, git)
  } catch (e) {
    throw new FolderKerjaError('worktree_gagal', (e as Error).message)
  }
  if (sesi) ubahSesi(nodeId, { worktree: lokasi })
  return lokasi
}

/** Dari daftar path, yang masih berupa folder di disk. Masukan yang bukan teks diabaikan. */
export function folderYangAda(paths: unknown): string[] {
  if (!Array.isArray(paths)) return []
  return paths
    .filter((p): p is string => typeof p === 'string' && p !== '')
    .slice(0, 500)
    .filter((p) => {
      try {
        return fs.statSync(p).isDirectory()
      } catch {
        return false
      }
    })
}
