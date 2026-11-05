import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  FolderKerjaError,
  folderYangAda,
  type DepFolder,
  siapkanFolderKerja,
  tentukanFolderKerja,
  validasiFolderKerja
} from '../../src/main/agent/folder-kerja'
import {
  akarRepo,
  bersihkanWorktree,
  buatWorktree,
  cabangChat,
  jalankanGitAsli,
  keadaanWorktree,
  lokasiWorktree,
  type HasilGit,
  type JalankanGit
} from '../../src/main/agent/git'
import { PengelolaSesi } from '../../src/main/agent/pengelola-sesi'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

const ok = (keluar = ''): HasilGit => ({ kode: 0, keluar, galat: '' })
const gagal = (galat = 'boom'): HasilGit => ({ kode: 128, keluar: '', galat })

/** Runner palsu: mencatat perintah, jawaban diambil dari fungsi `jawab`. */
function runnerPalsu(jawab: (args: string[], cwd: string) => HasilGit = () => ok()) {
  const panggilan: { args: string[]; cwd: string }[] = []
  const git: JalankanGit = async (args, cwd) => {
    panggilan.push({ args, cwd })
    return jawab(args, cwd)
  }
  return { git, panggilan }
}

const folderAda = { isDirectory: () => true }
const dep: DepFolder = { statFn: () => folderAda, terlarang: [] }
const P = (...b: string[]): string => path.resolve(path.sep, ...b)

describe('validasiFolderKerja', () => {
  it('menerima folder yang ada dan menormalkan path-nya', () => {
    expect(validasiFolderKerja(P('proyek', 'a', '..', 'b'), dep)).toBe(P('proyek', 'b'))
  })

  it('menolak path relatif, akar disk, folder terlarang, folder hilang, dan file', () => {
    const kode = (f: string, d = dep): string | undefined => {
      try {
        validasiFolderKerja(f, d)
      } catch (e) {
        return (e as FolderKerjaError).kode
      }
    }
    expect(kode('proyek/a')).toBe('tidak_aman')
    expect(kode(path.parse(process.cwd()).root)).toBe('tidak_aman')
    expect(kode(P('rumah', 'saya'), { ...dep, terlarang: [P('rumah', 'saya')] })).toBe('tidak_aman')
    expect(kode(P('rumah', 'saya', 'proyek'), { ...dep, terlarang: [P('rumah', 'saya')] })).toBe(
      undefined
    )
    expect(kode(P('x'), { ...dep, statFn: () => null })).toBe('tidak_ada')
    expect(kode(P('x'), { ...dep, statFn: () => ({ isDirectory: () => false }) })).toBe(
      'bukan_folder'
    )
  })

  it('menolak folder rumah user pada bawaan', () => {
    expect(() => validasiFolderKerja(os.homedir())).toThrow(/terlalu luas/)
  })
})

describe('git: runner palsu', () => {
  it('lokasi worktree ada di luar repo, per nama repo dan chat', () => {
    expect(lokasiWorktree(P('dev', 'olsera'), 7)).toBe(
      path.join(P('dev'), '.fungu-worktrees', 'olsera', 'chat-7')
    )
  })

  it('akarRepo null kalau bukan repo', async () => {
    expect(await akarRepo(P('x'), runnerPalsu(() => gagal()).git)).toBeNull()
    expect(await akarRepo(P('x'), runnerPalsu(() => ok('D:/dev/olsera\n')).git)).toBe(
      path.resolve('D:/dev/olsera')
    )
  })

  it('buat worktree: cabang baru dari HEAD, atau pakai cabang lama', async () => {
    const baru = runnerPalsu((a) => (a[0] === 'rev-parse' ? gagal() : ok()))
    const lokasi = await buatWorktree(P('dev', 'r'), 3, baru.git)
    expect(baru.panggilan[1]!.args).toEqual([
      'worktree',
      'add',
      '-b',
      cabangChat(3),
      lokasi,
      'HEAD'
    ])

    const lama = runnerPalsu()
    await buatWorktree(P('dev', 'r'), 3, lama.git)
    expect(lama.panggilan[1]!.args).toEqual(['worktree', 'add', lokasi, cabangChat(3)])

    await expect(buatWorktree(P('dev', 'r'), 3, runnerPalsu(() => gagal('x')).git)).rejects.toThrow(
      /x/
    )
  })

  it('bersihkan: kotor atau ada commit unik → minta konfirmasi, tidak menghapus', async () => {
    const kotor = runnerPalsu((a) => ok(a[0] === 'status' ? ' M a.ts\n' : '0\n'))
    const h = await bersihkanWorktree(P('dev', 'r'), 1, kotor.git)
    expect(h).toEqual({
      hasil: 'butuh_konfirmasi',
      keadaan: { belumDisimpan: true, commitBelumMasuk: 0 }
    })
    expect(kotor.panggilan.some((c) => c.args[0] === 'worktree')).toBe(false)

    const unik = runnerPalsu((a) => ok(a[0] === 'status' ? '' : '2\n'))
    expect((await bersihkanWorktree(P('dev', 'r'), 1, unik.git)).hasil).toBe('butuh_konfirmasi')
  })

  it('bersihkan bersih: remove tanpa --force, hapus cabang dengan -d', async () => {
    const r = runnerPalsu((a) => ok(a[0] === 'status' ? '' : '0\n'))
    expect(await bersihkanWorktree(P('dev', 'r'), 1, r.git)).toEqual({ hasil: 'dibuang' })
    const perintah = r.panggilan.map((c) => c.args.join(' '))
    expect(perintah.some((p) => p.startsWith('worktree remove ') && !p.includes('--force'))).toBe(
      true
    )
    expect(perintah).toContain(`branch -d ${cabangChat(1)}`)
  })

  it('bersihkan paksa: lewati cek, remove --force dan branch -D', async () => {
    const r = runnerPalsu()
    await bersihkanWorktree(P('dev', 'r'), 1, r.git, { paksa: true })
    const perintah = r.panggilan.map((c) => c.args.join(' '))
    expect(perintah.some((p) => p.startsWith('worktree remove --force '))).toBe(true)
    expect(perintah).toContain(`branch -D ${cabangChat(1)}`)
    expect(perintah.some((p) => p.startsWith('status'))).toBe(false)
  })

  it('galat git saat cek status dilaporkan gagal, bukan dianggap aman', async () => {
    const r = runnerPalsu(() => gagal('rusak'))
    const h = await bersihkanWorktree(P('dev', 'r'), 1, r.git)
    expect(h.hasil).toBe('gagal')
    expect(r.panggilan.some((c) => c.args[0] === 'worktree')).toBe(false)
  })
})

describe('siapkanFolderKerja (DB + runner palsu)', () => {
  let grup: number
  let chat: number

  beforeEach(() => {
    const db = bukaDb(':memory:')
    db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
    grup = nodeRepo.buatNode({ jenis: 'grup', nama: 'G', folder_kerja: P('proyek') }).id
    const sub = nodeRepo.buatNode({ jenis: 'grup', nama: 'S', parent_id: grup }).id
    chat = nodeRepo.buatNode({ jenis: 'chat', nama: 'C', parent_id: sub }).id
    sesiRepo.buatSesi({ node_id: chat, provider_id: 1 })
  })
  afterEach(() => tutupDb())

  it('chat mewarisi folder kerja dari grup induk terdekat', () => {
    expect(tentukanFolderKerja(chat, dep)).toBe(P('proyek'))
  })

  it('folder milik chat/sub-grup menimpa warisan', () => {
    nodeRepo.ubahNode(chat, { folder_kerja: P('lain') })
    expect(tentukanFolderKerja(chat, dep)).toBe(P('lain'))
  })

  it('tanpa folder di seluruh rantai → null', () => {
    nodeRepo.ubahNode(grup, { folder_kerja: null })
    expect(tentukanFolderKerja(chat, dep)).toBeNull()
  })

  it('tanpa worktree: kembalikan folder apa adanya', async () => {
    expect(await siapkanFolderKerja(chat, dep)).toBe(P('proyek'))
  })

  it('folder tidak ada ditolak', async () => {
    await expect(siapkanFolderKerja(chat, { ...dep, statFn: () => null })).rejects.toMatchObject({
      kode: 'tidak_ada'
    })
  })

  it('pakaiWorktree: bikin worktree, simpan ke sesi, dan dipakai ulang di panggilan berikutnya', async () => {
    const r = runnerPalsu((a) =>
      a[0] === 'rev-parse' && a[1] === '--show-toplevel'
        ? ok(P('proyek') + '\n')
        : a[0] === 'rev-parse'
          ? gagal()
          : ok()
    )
    const lokasi = await siapkanFolderKerja(chat, { ...dep, git: r.git, pakaiWorktree: true })
    expect(lokasi).toBe(lokasiWorktree(P('proyek'), chat))
    expect(sesiRepo.ambilSesi(chat)!.worktree).toBe(lokasi)

    const n = r.panggilan.length
    const lagi = await siapkanFolderKerja(chat, { ...dep, git: r.git, pakaiWorktree: true })
    expect(lagi).toBe(lokasi)
    expect(r.panggilan.length).toBe(n)
  })

  it('pakaiWorktree di folder non-git ditolak dengan jelas', async () => {
    const r = runnerPalsu(() => gagal('not a git repository'))
    await expect(
      siapkanFolderKerja(chat, { ...dep, git: r.git, pakaiWorktree: true })
    ).rejects.toMatchObject({ kode: 'bukan_repo' })
    expect(sesiRepo.ambilSesi(chat)!.worktree).toBeNull()
  })

  it('PengelolaSesi menolak chat tanpa folder kerja, dan tidak spawn apa pun', async () => {
    nodeRepo.ubahNode(grup, { folder_kerja: null })
    let spawn = 0
    const m = new PengelolaSesi()
    await expect(
      m.kirimDiFolderKerja(chat, 'halo', {
        ...dep,
        spawnFn: () => {
          spawn++
          throw new Error('tidak boleh')
        }
      })
    ).rejects.toBeInstanceOf(FolderKerjaError)
    expect(spawn).toBe(0)
  })

  it('PengelolaSesi meneruskan folder kerja sebagai cwd', async () => {
    let cwd: string | undefined
    const m = new PengelolaSesi()
    await m
      .kirimDiFolderKerja(chat, 'halo', {
        ...dep,
        spawnFn: (_p, _a, o) => {
          cwd = o.cwd
          throw new Error('berhenti di sini')
        }
      })
      .catch(() => undefined)
    expect(cwd).toBe(P('proyek'))
  })
})

describe('git asli di repo sementara', () => {
  let akar: string
  let dasar: string

  const git = (cwd: string, ...args: string[]): string =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@t',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@t'
      }
    })

  beforeEach(() => {
    dasar = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-wt-')))
    akar = path.join(dasar, 'repo')
    fs.mkdirSync(akar)
    git(akar, 'init', '-q', '-b', 'main')
    fs.writeFileSync(path.join(akar, 'a.txt'), 'satu\n')
    git(akar, 'add', '.')
    git(akar, 'commit', '-q', '-m', 'awal')
  })
  afterEach(() => fs.rmSync(dasar, { recursive: true, force: true }))

  it('buat → bersih → buang; cabang ikut hilang', async () => {
    expect(await akarRepo(akar, jalankanGitAsli)).toBe(akar)
    const lokasi = await buatWorktree(akar, 5, jalankanGitAsli)
    expect(fs.existsSync(path.join(lokasi, 'a.txt'))).toBe(true)
    expect(await keadaanWorktree(lokasi, 5, jalankanGitAsli)).toEqual({
      belumDisimpan: false,
      commitBelumMasuk: 0
    })

    expect(await bersihkanWorktree(akar, 5, jalankanGitAsli)).toEqual({ hasil: 'dibuang' })
    expect(fs.existsSync(lokasi)).toBe(false)
    expect(git(akar, 'branch', '--list', cabangChat(5)).trim()).toBe('')
  })

  it('perubahan belum disimpan tidak dibuang tanpa konfirmasi', async () => {
    const lokasi = await buatWorktree(akar, 6, jalankanGitAsli)
    fs.writeFileSync(path.join(lokasi, 'baru.txt'), 'penting\n')

    const h = await bersihkanWorktree(akar, 6, jalankanGitAsli)
    expect(h.hasil).toBe('butuh_konfirmasi')
    expect(fs.existsSync(path.join(lokasi, 'baru.txt'))).toBe(true)

    expect(await bersihkanWorktree(akar, 6, jalankanGitAsli, { paksa: true })).toEqual({
      hasil: 'dibuang'
    })
    expect(fs.existsSync(lokasi)).toBe(false)
  })

  it('commit yang hanya ada di cabang chat juga ditahan', async () => {
    const lokasi = await buatWorktree(akar, 8, jalankanGitAsli)
    fs.writeFileSync(path.join(lokasi, 'b.txt'), 'dua\n')
    git(lokasi, 'add', '.')
    git(lokasi, 'commit', '-q', '-m', 'kerja agent')

    const h = await bersihkanWorktree(akar, 8, jalankanGitAsli)
    expect(h).toEqual({
      hasil: 'butuh_konfirmasi',
      keadaan: { belumDisimpan: false, commitBelumMasuk: 1 }
    })
    expect(fs.existsSync(lokasi)).toBe(true)

    // Setelah digabung ke main, aman dibuang.
    git(akar, 'merge', '-q', cabangChat(8))
    expect(await bersihkanWorktree(akar, 8, jalankanGitAsli)).toEqual({ hasil: 'dibuang' })
  })

  it('buat ulang setelah dibuang memakai nama yang sama tanpa galat', async () => {
    await buatWorktree(akar, 9, jalankanGitAsli)
    await bersihkanWorktree(akar, 9, jalankanGitAsli)
    const lagi = await buatWorktree(akar, 9, jalankanGitAsli)
    expect(fs.existsSync(lagi)).toBe(true)
  })
})

describe('folderYangAda', () => {
  it('hanya mengembalikan path yang masih berupa folder', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-ada-'))
    const berkas = path.join(dir, 'a.txt')
    fs.writeFileSync(berkas, 'x')
    try {
      expect(folderYangAda([dir, berkas, path.join(dir, 'tidak-ada')])).toEqual([dir])
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('mengabaikan masukan yang bukan daftar teks', () => {
    expect(folderYangAda('D:/kerja')).toEqual([])
    expect(folderYangAda([1, null, '', {}])).toEqual([])
  })
})
