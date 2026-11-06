/** Uji izin gambar di luar folder kerja (T-087, opsi C). */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BerkasError, selesaikanBerkas } from '../../src/main/ipc/berkas-aturan'
import { siapkanGambar } from '../../src/main/ipc/gambar-aturan'
import { izinChat, izinkanBerkasLuar, resetIzinLuar } from '../../src/main/ipc/izin-luar'

const kode = (f: () => unknown): string | undefined => {
  try {
    f()
    return undefined
  } catch (e) {
    return e instanceof BerkasError ? e.kode : `lain: ${String(e)}`
  }
}

describe('izin berkas di luar folder kerja', () => {
  let akar: string
  let luar: string
  let gambar: string

  beforeEach(() => {
    resetIzinLuar()
    akar = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-izin-kerja-'))
    luar = fs.mkdtempSync(path.join(os.tmpdir(), 'fungu-izin-luar-'))
    gambar = path.join(luar, 'a.png')
    fs.writeFileSync(gambar, Buffer.from('89504e470d0a1a0a', 'hex'))
  })
  afterEach(() => {
    fs.rmSync(akar, { recursive: true, force: true })
    fs.rmSync(luar, { recursive: true, force: true })
  })

  it('tanpa izin, berkas di luar folder ditolak', () => {
    expect(kode(() => selesaikanBerkas(akar, gambar, null, { izin: izinChat(1) }))).toBe('di_luar')
    expect(() => siapkanGambar(gambar, akar, { izin: izinChat(1) })).toThrow()
  })

  it('setelah diizinkan, berkas itu bisa dibuka dan diunduh untuk chat itu saja', () => {
    izinkanBerkasLuar(1, gambar)
    expect(selesaikanBerkas(akar, gambar, null, { izin: izinChat(1) }).path.toLowerCase()).toBe(
      fs.realpathSync.native(gambar).toLowerCase()
    )
    expect(siapkanGambar(gambar, akar, { izin: izinChat(1) }).ekstensi).toBe('png')
    // chat lain tidak ikut diizinkan
    expect(kode(() => selesaikanBerkas(akar, gambar, null, { izin: izinChat(2) }))).toBe('di_luar')
  })

  it('izin hanya untuk berkas itu, bukan tetangganya', () => {
    const lain = path.join(luar, 'b.png')
    fs.writeFileSync(lain, 'x')
    izinkanBerkasLuar(1, gambar)
    expect(kode(() => selesaikanBerkas(akar, lain, null, { izin: izinChat(1) }))).toBe('di_luar')
  })

  it('menolak path relatif, bukan gambar, dan berkas yang tidak ada', () => {
    const teks = path.join(luar, 'catatan.txt')
    fs.writeFileSync(teks, 'x')
    expect(kode(() => izinkanBerkasLuar(1, 'a.png'))).toBe('jalur')
    expect(kode(() => izinkanBerkasLuar(1, teks))).toBe('jalur')
    expect(kode(() => izinkanBerkasLuar(1, path.join(luar, 'tidak-ada.png')))).toBe('tidak_ada')
    expect(kode(() => izinkanBerkasLuar(1, luar + path.sep + 'x.png'))).toBe('tidak_ada')
  })
})
