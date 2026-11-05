/** Uji aturan buka berkas di main (T-082): batas folder kerja + perintah editor. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  BerkasError,
  PERINTAH_EDITOR_BAWAAN,
  argumenBerkas,
  cariProgram,
  exeDariShim,
  pecahPerintahEditor,
  selesaikanBerkas
} from '../../src/main/ipc/berkas-aturan'

const kode = (f: () => unknown): string | undefined => {
  try {
    f()
    return undefined
  } catch (e) {
    return e instanceof BerkasError ? e.kode : `lain: ${String(e)}`
  }
}

describe('selesaikanBerkas', () => {
  let dasar: string
  let kerja: string

  beforeEach(() => {
    dasar = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-berkas-')))
    kerja = path.join(dasar, 'proyek')
    fs.mkdirSync(path.join(kerja, 'src'), { recursive: true })
    fs.writeFileSync(path.join(kerja, 'src', 'a.ts'), 'export const a = 1\n')
    fs.writeFileSync(path.join(dasar, 'luar.ts'), 'x\n')
  })

  afterEach(() => fs.rmSync(dasar, { recursive: true, force: true }))

  it('menerima path relatif di dalam folder kerja dan membawa nomor baris', () => {
    const hasil = selesaikanBerkas(kerja, 'src/a.ts', 12)
    expect(hasil.path).toBe(path.join(kerja, 'src', 'a.ts'))
    expect(hasil.baris).toBe(12)
    expect(selesaikanBerkas(kerja, 'src\\a.ts').path).toBe(path.join(kerja, 'src', 'a.ts'))
    expect(selesaikanBerkas(kerja, 'src/../src/a.ts').path).toBe(path.join(kerja, 'src', 'a.ts'))
  })

  it('menerima path absolut yang masih di dalam folder kerja', () => {
    const mutlak = path.join(kerja, 'src', 'a.ts')
    expect(selesaikanBerkas(kerja, mutlak).path).toBe(mutlak)
  })

  it('menolak path relatif yang keluar folder kerja', () => {
    expect(kode(() => selesaikanBerkas(kerja, '../luar.ts'))).toBe('di_luar')
    expect(kode(() => selesaikanBerkas(kerja, 'src/../../luar.ts'))).toBe('di_luar')
  })

  it('menolak path absolut di luar folder kerja', () => {
    expect(kode(() => selesaikanBerkas(kerja, path.join(dasar, 'luar.ts')))).toBe('di_luar')
    expect(kode(() => selesaikanBerkas(kerja, path.join(dasar, 'proyek-lain', 'a.ts')))).toBe(
      'di_luar'
    )
  })

  it('menolak berkas yang tidak ada dan folder', () => {
    expect(kode(() => selesaikanBerkas(kerja, 'src/hilang.ts'))).toBe('tidak_ada')
    expect(kode(() => selesaikanBerkas(kerja, 'src'))).toBe('bukan_berkas')
  })

  it('menolak chat tanpa folder kerja atau folder yang sudah hilang', () => {
    expect(kode(() => selesaikanBerkas(null, 'src/a.ts'))).toBe('folder')
    expect(kode(() => selesaikanBerkas(undefined, 'src/a.ts'))).toBe('folder')
    expect(kode(() => selesaikanBerkas(path.join(dasar, 'hilang'), 'a.ts'))).toBe('folder')
  })

  it('pesannya menyebut path aslinya, bukan path hasil resolve', () => {
    try {
      selesaikanBerkas(kerja, '../luar.ts')
      expect.unreachable()
    } catch (e) {
      expect((e as Error).message).toContain('../luar.ts')
    }
  })
})

describe('pecahPerintahEditor', () => {
  it('memecah perintah jadi argv', () => {
    expect(pecahPerintahEditor('code -g')).toEqual(['code', '-g'])
    expect(pecahPerintahEditor('  cursor   -g ')).toEqual(['cursor', '-g'])
    expect(pecahPerintahEditor('C:\\Apps\\Sublime\\subl.exe')).toEqual([
      'C:\\Apps\\Sublime\\subl.exe'
    ])
  })

  it('kembali ke bawaan untuk isian kosong atau berbahaya', () => {
    for (const aneh of [
      null,
      undefined,
      12,
      '',
      '   ',
      'code; rm -rf /',
      'code && whoami',
      'code $(id)',
      'a b c d e'
    ]) {
      expect(pecahPerintahEditor(aneh)).toEqual([...PERINTAH_EDITOR_BAWAAN])
    }
  })
})

describe('argumenBerkas', () => {
  it('menempelkan nomor baris seperti `code -g`', () => {
    expect(argumenBerkas('C:\\p\\a.ts', 12)).toBe('C:\\p\\a.ts:12')
    expect(argumenBerkas('C:\\p\\a.ts', null)).toBe('C:\\p\\a.ts')
  })
})

describe('cariProgram', () => {
  let dasar: string

  beforeEach(() => {
    dasar = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-exe-'))
    fs.mkdirSync(path.join(dasar, 'bin'))
    fs.writeFileSync(path.join(dasar, 'bin', 'code.cmd'), '@echo off\n')
  })

  afterEach(() => fs.rmSync(dasar, { recursive: true, force: true }))

  it('menemukan program lewat PATH + PATHEXT seperti Windows', () => {
    const env = { PATH: path.join(dasar, 'bin'), PATHEXT: '.EXE;.CMD' }
    // Ekstensi mengikuti ejaan PATHEXT; Windows tidak peduli huruf besar/kecil.
    expect(cariProgram('code', { env, windows: true })).toBe(path.join(dasar, 'bin', 'code.CMD'))
    expect(cariProgram('tidak-ada', { env, windows: true })).toBeNull()
  })

  it('nama dengan pemisah path dipakai langsung', () => {
    const shim = path.join(dasar, 'bin', 'code.cmd')
    expect(cariProgram(shim, { windows: true })).toBe(shim)
    expect(cariProgram(path.join(dasar, 'bin', 'hilang.exe'), { windows: true })).toBeNull()
  })
})

describe('exeDariShim', () => {
  let dasar: string

  beforeEach(() => {
    dasar = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-shim-'))
    fs.mkdirSync(path.join(dasar, 'bin'))
    fs.writeFileSync(path.join(dasar, 'bin', 'code.cmd'), '@echo off\n')
    fs.writeFileSync(path.join(dasar, 'Code.exe'), '')
  })

  afterEach(() => fs.rmSync(dasar, { recursive: true, force: true }))

  it('shim .cmd diterjemahkan ke .exe di folder atasnya', () => {
    expect(exeDariShim(path.join(dasar, 'bin', 'code.cmd'))).toBe(path.join(dasar, 'Code.exe'))
  })

  it('program .exe dipakai apa adanya; shim tanpa .exe pasangannya jadi null', () => {
    expect(exeDariShim(path.join(dasar, 'Code.exe'))).toBe(path.join(dasar, 'Code.exe'))
    expect(exeDariShim(path.join(dasar, 'bin', 'lain.cmd'))).toBeNull()
    expect(exeDariShim(path.join(dasar, 'bin'))).toBe(path.join(dasar, 'bin'))
  })
})
