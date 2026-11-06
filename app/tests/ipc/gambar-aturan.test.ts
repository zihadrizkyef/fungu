/** Uji aturan simpan gambar di main (T-081): sumber gambar + batas folder kerja + 32 MB. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BATAS_GAMBAR_BYTES } from '../../src/shared/gambar'
import { GambarError, labelJenisGambar, siapkanGambar } from '../../src/main/ipc/gambar-aturan'

const kode = (f: () => unknown): string | undefined => {
  try {
    f()
    return undefined
  } catch (e) {
    return e instanceof GambarError ? e.kode : `lain: ${String(e)}`
  }
}

const pesan = (f: () => unknown): string => {
  try {
    f()
    return ''
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

/** `data:image/png` 1×1 px, cukup untuk memeriksa jalur data URL. */
const PNG_1PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wFPhjWQAAAAAElFTkSuQmCC'

describe('siapkanGambar dari data URL', () => {
  it('mengurai data URL gambar jadi isi berkas + ekstensi', () => {
    const hasil = siapkanGambar(PNG_1PX, null)
    expect(hasil.ekstensi).toBe('png')
    expect(hasil.isi.subarray(0, 4).toString('hex')).toBe('89504e47')
    expect(hasil.isi.length).toBeGreaterThan(50)
  })

  it('data URL yang bukan gambar ditolak', () => {
    expect(kode(() => siapkanGambar('data:text/html;base64,PGI+', null))).toBe('data')
    expect(kode(() => siapkanGambar('data:image/png,plain', null))).toBe('data')
    expect(kode(() => siapkanGambar('data:image/tiff;base64,AAAA', null))).toBe('bukan_gambar')
  })

  it('sumber kosong ditolak', () => {
    expect(kode(() => siapkanGambar('   ', null))).toBe('sumber')
  })
})

describe('siapkanGambar dari berkas di folder kerja', () => {
  let dasar: string
  let kerja: string

  beforeEach(() => {
    dasar = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-gambar-')))
    kerja = path.join(dasar, 'proyek')
    fs.mkdirSync(path.join(kerja, 'aset'), { recursive: true })
    fs.writeFileSync(path.join(kerja, 'aset', 'a.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    fs.writeFileSync(path.join(kerja, 'catatan.txt'), 'bukan gambar\n')
    fs.writeFileSync(path.join(dasar, 'luar.png'), Buffer.from([0x89, 0x50]))
  })

  afterEach(() => fs.rmSync(dasar, { recursive: true, force: true }))

  it('menerima berkas gambar relatif di dalam folder kerja', () => {
    const hasil = siapkanGambar('aset/a.png', kerja)
    expect(hasil.ekstensi).toBe('png')
    expect([...hasil.isi]).toEqual([0x89, 0x50, 0x4e, 0x47])
    expect(siapkanGambar(`file:///${kerja.replace(/\\/g, '/')}/aset/a.png`, kerja).ekstensi).toBe(
      'png'
    )
  })

  it('menolak berkas gambar di luar folder kerja', () => {
    for (const sumber of ['../luar.png', path.join(dasar, 'luar.png')]) {
      expect(kode(() => siapkanGambar(sumber, kerja))).toBe('sumber')
      expect(pesan(() => siapkanGambar(sumber, kerja))).toContain('luar')
    }
  })

  it('menolak chat tanpa folder kerja dan berkas yang tidak ada', () => {
    expect(kode(() => siapkanGambar('aset/a.png', null))).toBe('sumber')
    expect(kode(() => siapkanGambar('aset/hilang.png', kerja))).toBe('sumber')
  })

  it('menolak berkas yang ada tapi bukan gambar', () => {
    expect(kode(() => siapkanGambar('catatan.txt', kerja))).toBe('bukan_gambar')
  })

  it('menolak gambar yang lebih dari 32 MB', () => {
    const besar = BATAS_GAMBAR_BYTES + 1
    expect(kode(() => siapkanGambar('aset/a.png', kerja, { ukuranBerkas: () => besar }))).toBe(
      'ukuran'
    )
    // Tepat 32 MB masih boleh.
    expect(
      siapkanGambar('aset/a.png', kerja, { ukuranBerkas: () => BATAS_GAMBAR_BYTES }).ekstensi
    ).toBe('png')
  })

  it('menolak berkas yang tidak bisa dibaca', () => {
    expect(kode(() => siapkanGambar('aset/a.png', kerja, { bacaBerkas: () => null }))).toBe('gagal')
  })
})

describe('siapkanGambar menolak sumber internet', () => {
  it('tidak pernah mengunduh gambar dari URL', () => {
    for (const sumber of [
      'https://contoh.test/a.png',
      'http://contoh.test/a.png',
      'blob:https://contoh.test/1',
      '//cdn.contoh.test/a.png'
    ]) {
      expect(kode(() => siapkanGambar(sumber, 'C:\\Proyek'))).toBe('sumber')
      expect(pesan(() => siapkanGambar(sumber, 'C:\\Proyek'))).toContain('internet')
    }
  })
})

describe('labelJenisGambar', () => {
  it('memberi nama yang enak dibaca untuk dialog simpan', () => {
    expect(labelJenisGambar('png')).toBe('Gambar PNG')
    expect(labelJenisGambar('jpg')).toBe('Gambar JPEG')
    expect(labelJenisGambar('webp')).toBe('Gambar WebP')
    expect(labelJenisGambar('xyz')).toBe('Gambar XYZ')
  })
})
