import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  CheckpointSesi,
  pindaiBerkas,
  pulihkanBerkas
} from '../../src/main/agent/checkpoint'

let folder: string

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-cp-'))
})

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true })
})

const tulis = (rel: string, isi: string): void => {
  const target = path.join(folder, rel)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, isi)
}

const baca = (rel: string): string => fs.readFileSync(path.join(folder, rel), 'utf8')

describe('pindaiBerkas (B22)', () => {
  it('menyalin isi berkas dengan kunci jalur relatif pemisah /', async () => {
    tulis('src/a.ts', 'isi a')
    tulis('src/dalam/b.ts', 'isi b')
    const snap = await pindaiBerkas(folder)
    expect(snap.get('src/a.ts')!.toString()).toBe('isi a')
    expect(snap.get('src/dalam/b.ts')!.toString()).toBe('isi b')
    expect(snap.size).toBe(2)
  })

  it('folder node_modules dan folder titik dilewati', async () => {
    tulis('node_modules/paket/index.js', 'berat')
    tulis('.git/HEAD', 'ref')
    tulis('src/a.ts', 'ikut')
    const snap = await pindaiBerkas(folder)
    expect([...snap.keys()]).toEqual(['src/a.ts'])
  })

  it('berkas lebih besar dari batas tidak disalin', async () => {
    tulis('kecil.txt', 'ok')
    fs.writeFileSync(path.join(folder, 'besar.bin'), Buffer.alloc(3_000_000, 1))
    const snap = await pindaiBerkas(folder)
    expect([...snap.keys()]).toEqual(['kecil.txt'])
  })
})

describe('pulihkanBerkas (B22)', () => {
  it('mengembalikan isi berkas seperti saat giliran mulai', async () => {
    tulis('src/a.ts', 'sebelum giliran')
    const snap = await pindaiBerkas(folder)
    // Agent mengubah berkas di tengah giliran.
    tulis('src/a.ts', 'sudah diubah agent')
    const dipulihkan = await pulihkanBerkas(folder, snap)
    expect(dipulihkan).toEqual(['src/a.ts'])
    expect(baca('src/a.ts')).toBe('sebelum giliran')
  })

  it('berkas baru buatan agent dibiarkan — hanya isi snapshot yang ditulis', async () => {
    tulis('lama.txt', 'lama')
    const snap = await pindaiBerkas(folder)
    tulis('baru.txt', 'dibuat agent')
    const dipulihkan = await pulihkanBerkas(folder, snap)
    expect(dipulihkan).toEqual(['lama.txt'])
    expect(baca('baru.txt')).toBe('dibuat agent')
  })

  it('berkas yang dihapus agent ikut dikembalikan', async () => {
    tulis('src/a.ts', 'isi')
    const snap = await pindaiBerkas(folder)
    fs.rmSync(path.join(folder, 'src/a.ts'))
    await pulihkanBerkas(folder, snap)
    expect(baca('src/a.ts')).toBe('isi')
  })
})

describe('CheckpointSesi (B22)', () => {
  it('snapshot diganti tiap awal giliran: hanya giliran terakhir yang tersimpan', async () => {
    const cp = new CheckpointSesi()
    tulis('a.txt', 'giliran 1')
    await cp.awal(7, folder)
    tulis('a.txt', 'giliran 2')
    await cp.awal(7, folder)
    expect(cp.ambil(7)!.berkas.get('a.txt')!.toString()).toBe('giliran 2')
  })

  it('hapus membuang snapshot; folder hilang tidak melempar', async () => {
    const cp = new CheckpointSesi()
    tulis('a.txt', 'isi')
    await cp.awal(7, folder)
    expect(cp.ambil(7)).not.toBeNull()
    cp.hapus(7)
    expect(cp.ambil(7)).toBeNull()
    await expect(cp.awal(8, path.join(folder, 'tidak-ada'))).resolves.toBeUndefined()
    expect(cp.ambil(8)).toBeNull()
  })

  it('folder yang bukan direktori dianggap tanpa checkpoint', async () => {
    const cp = new CheckpointSesi()
    await expect(cp.awal(9, path.join(folder, 'a.txt'))).resolves.toBeUndefined()
    expect(cp.ambil(9)).toBeNull()
  })
})
