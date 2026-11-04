import { execFile } from 'node:child_process'
import path from 'node:path'

/** Hasil satu perintah git. `kode` null berarti git tidak bisa dijalankan sama sekali. */
export interface HasilGit {
  kode: number | null
  keluar: string
  galat: string
}

/** Penjalan perintah git. Bisa diganti runner palsu di test. */
export type JalankanGit = (args: string[], cwd: string) => Promise<HasilGit>

export const jalankanGitAsli: JalankanGit = (args, cwd) =>
  new Promise((selesai) => {
    execFile(
      'git',
      args,
      { cwd, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (galat, keluar, stderr) => {
        if (!galat) return selesai({ kode: 0, keluar, galat: stderr })
        const kode = typeof galat.code === 'number' ? galat.code : null
        selesai({ kode, keluar, galat: stderr || galat.message })
      }
    )
  })

/** Cabang khusus satu chat. */
export const cabangChat = (nodeId: number): string => `fungu/chat-${nodeId}`

/**
 * Lokasi worktree chat: `<induk repo>/.fungu-worktrees/<nama repo>/chat-<id>`.
 * Letaknya di luar repo, jadi tidak mengotori `git status` dan tidak ikut terindeks (K-20).
 */
export function lokasiWorktree(akarRepo: string, nodeId: number): string {
  const akar = path.resolve(akarRepo)
  return path.join(path.dirname(akar), '.fungu-worktrees', path.basename(akar), `chat-${nodeId}`)
}

/** Akar repo git yang memuat `folder`, atau null kalau bukan repo git. */
export async function akarRepo(folder: string, git: JalankanGit): Promise<string | null> {
  const h = await git(['rev-parse', '--show-toplevel'], folder)
  const baris = h.keluar.trim()
  return h.kode === 0 && baris ? path.resolve(baris) : null
}

export interface KeadaanWorktree {
  /** Ada perubahan (termasuk file baru) yang belum di-commit. */
  belumDisimpan: boolean
  /** Jumlah commit yang hanya ada di cabang chat ini (belum masuk cabang lain). */
  commitBelumMasuk: number
}

/** Cek apakah worktree aman dibuang. Galat git dianggap tidak aman (lempar error). */
export async function keadaanWorktree(
  lokasi: string,
  nodeId: number,
  git: JalankanGit
): Promise<KeadaanWorktree> {
  const status = await git(['status', '--porcelain'], lokasi)
  if (status.kode !== 0) throw new Error(`git status gagal: ${status.galat.trim()}`)
  const unik = await git(
    ['rev-list', '--count', 'HEAD', '--not', `--exclude=${cabangChat(nodeId)}`, '--branches'],
    lokasi
  )
  if (unik.kode !== 0) throw new Error(`git rev-list gagal: ${unik.galat.trim()}`)
  return {
    belumDisimpan: status.keluar.trim().length > 0,
    commitBelumMasuk: Number.parseInt(unik.keluar.trim(), 10) || 0
  }
}

/** Buat worktree + cabang baru dari HEAD. Cabang yang sudah ada dipakai ulang. */
export async function buatWorktree(
  akar: string,
  nodeId: number,
  git: JalankanGit
): Promise<string> {
  const lokasi = lokasiWorktree(akar, nodeId)
  const cabang = cabangChat(nodeId)
  const ada = await git(['rev-parse', '--verify', '--quiet', `refs/heads/${cabang}`], akar)
  const args =
    ada.kode === 0
      ? ['worktree', 'add', lokasi, cabang]
      : ['worktree', 'add', '-b', cabang, lokasi, 'HEAD']
  const h = await git(args, akar)
  if (h.kode !== 0) throw new Error(`Gagal membuat worktree: ${h.galat.trim()}`)
  return lokasi
}

export type HasilBersihkan =
  | { hasil: 'dibuang' }
  | { hasil: 'butuh_konfirmasi'; keadaan: KeadaanWorktree }
  | { hasil: 'gagal'; pesan: string }

/**
 * Buang worktree chat. Kalau masih ada perubahan atau commit yang belum masuk cabang lain,
 * TIDAK menghapus apa-apa dan mengembalikan `butuh_konfirmasi` supaya UI bisa bertanya.
 * Dengan `paksa: true` (user sudah setuju) worktree dan cabangnya dibuang.
 */
export async function bersihkanWorktree(
  akar: string,
  nodeId: number,
  git: JalankanGit,
  opsi: { paksa?: boolean } = {}
): Promise<HasilBersihkan> {
  const lokasi = lokasiWorktree(akar, nodeId)
  if (!opsi.paksa) {
    let k: KeadaanWorktree
    try {
      k = await keadaanWorktree(lokasi, nodeId, git)
    } catch (e) {
      return { hasil: 'gagal', pesan: (e as Error).message }
    }
    if (k.belumDisimpan || k.commitBelumMasuk > 0) return { hasil: 'butuh_konfirmasi', keadaan: k }
  }
  const hapus = await git(['worktree', 'remove', ...(opsi.paksa ? ['--force'] : []), lokasi], akar)
  if (hapus.kode !== 0) return { hasil: 'gagal', pesan: hapus.galat.trim() }
  // Cabang dibuang hanya kalau aman (`-d`); dengan paksa user sudah setuju (`-D`).
  await git(['branch', opsi.paksa ? '-D' : '-d', cabangChat(nodeId)], akar)
  return { hasil: 'dibuang' }
}
