/** Uji pencarian berkas untuk menu `@` (T-106). */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cocokkanBerkas, pindaiBerkas } from '../../src/main/ipc/pemicu-aturan'

let folder = ''

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-pemicu-'))
})
afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true })
})

const tulis = (rel: string): void => {
  const target = path.join(folder, rel)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, 'x')
}

describe('pindaiBerkas', () => {
  it('mengembalikan jalur relatif bertanda / dan melewati node_modules, .git, dist', () => {
    tulis('README.md')
    tulis('src/a.ts')
    tulis('src/dalam/b.ts')
    tulis('node_modules/x/index.js')
    tulis('.git/HEAD')
    tulis('dist/out.js')
    expect(pindaiBerkas(folder)).toEqual(['README.md', 'src/a.ts', 'src/dalam/b.ts'])
  })

  it('berhenti di batas jumlah berkas', () => {
    for (let i = 0; i < 10; i++) tulis(`f${i}.txt`)
    expect(pindaiBerkas(folder, 4)).toHaveLength(4)
  })

  it('folder yang tidak ada: kosong, tanpa galat', () => {
    expect(pindaiBerkas(path.join(folder, 'tidak-ada'))).toEqual([])
  })
})

describe('cocokkanBerkas', () => {
  const semua = ['docs/panel.md', 'app/src/PanelChat.tsx', 'app/panel/index.ts', 'lain/a.ts']

  it('awalan nama berkas dulu, lalu memuat di nama, lalu memuat di jalur', () => {
    expect(cocokkanBerkas(semua, 'panel')).toEqual([
      'docs/panel.md',
      'app/src/PanelChat.tsx',
      'app/panel/index.ts'
    ])
  })

  it('kueri kosong: awal daftar, dipotong di maks', () => {
    expect(cocokkanBerkas(semua, '', 2)).toEqual(['docs/panel.md', 'app/src/PanelChat.tsx'])
  })

  it('garis miring terbalik dianggap /', () => {
    expect(cocokkanBerkas(semua, 'app\\panel')).toEqual(['app/panel/index.ts'])
  })

  it('tidak ada yang cocok: kosong', () => {
    expect(cocokkanBerkas(semua, 'zzz')).toEqual([])
  })
})
