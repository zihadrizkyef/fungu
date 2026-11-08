/** Uji pengingat keadaan jendela (T-116): baca/tulis `jendela.json` dan merapikannya ke layar. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  bacaKeadaan,
  rapikanKeadaan,
  tulisKeadaan,
  type AreaLayar,
  type KeadaanJendela
} from '../../src/main/jendela/keadaan'

const MINIMUM = { lebar: 900, tinggi: 600 }
const LAYAR_UTAMA: AreaLayar = { x: 0, y: 0, lebar: 1920, tinggi: 1040 }
const LAYAR_KIRI: AreaLayar = { x: -1600, y: 0, lebar: 1600, tinggi: 900 }

const keadaan = (sebagian: Partial<KeadaanJendela> = {}): KeadaanJendela => ({
  x: 200,
  y: 120,
  lebar: 1280,
  tinggi: 800,
  maksimal: false,
  ...sebagian
})

let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'fungu-jendela-'))
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

describe('rapikanKeadaan', () => {
  it('memakai posisi dan ukuran tersimpan apa adanya kalau masih di layar', () => {
    expect(rapikanKeadaan(keadaan(), [LAYAR_UTAMA], MINIMUM)).toEqual({
      batas: { x: 200, y: 120, lebar: 1280, tinggi: 800 },
      maksimal: false
    })
  })

  it('tidak memulihkan jendela yang monitor terakhirnya sudah dicabut', () => {
    const hasil = rapikanKeadaan(keadaan({ x: 3000 }), [LAYAR_UTAMA], MINIMUM)
    expect(hasil.batas).toBeNull()
    expect(hasil.maksimal).toBe(false)
  })

  it('menerima posisi negatif di monitor sebelah kiri', () => {
    const hasil = rapikanKeadaan(keadaan({ x: -1500, y: 50 }), [LAYAR_UTAMA, LAYAR_KIRI], MINIMUM)
    expect(hasil.batas).toEqual({ x: -1500, y: 50, lebar: 1280, tinggi: 800 })
  })

  it('menarik jendela yang tergeser keluar layar supaya seluruhnya terlihat', () => {
    const hasil = rapikanKeadaan(keadaan({ x: 1500, y: 900 }), [LAYAR_UTAMA], MINIMUM)
    expect(hasil.batas).toEqual({ x: 1920 - 1280, y: 1040 - 800, lebar: 1280, tinggi: 800 })
  })

  it('memotong ukuran ke area kerja saat resolusi mengecil', () => {
    const kecil: AreaLayar = { x: 0, y: 0, lebar: 1366, tinggi: 728 }
    const hasil = rapikanKeadaan(keadaan({ x: 40, y: 20 }), [kecil], MINIMUM)
    // Lebar 1280 masih muat, tinggi 800 dipotong ke 728 dan jendela ditarik ke atas.
    expect(hasil.batas).toEqual({ x: 40, y: 0, lebar: 1280, tinggi: 728 })
  })

  it('tidak membuka jendela lebih kecil dari batas minimum', () => {
    const hasil = rapikanKeadaan(keadaan({ lebar: 320, tinggi: 200 }), [LAYAR_UTAMA], MINIMUM)
    expect(hasil.batas).toEqual({ x: 200, y: 120, lebar: 900, tinggi: 600 })
  })

  it('membuang posisi minimize Windows (-32000)', () => {
    expect(
      rapikanKeadaan(keadaan({ x: -32000, y: -32000 }), [LAYAR_UTAMA], MINIMUM).batas
    ).toBeNull()
  })

  it('tetap memulihkan maksimal walau batas tersimpan tidak terpakai', () => {
    const hasil = rapikanKeadaan(keadaan({ x: 3000, maksimal: true }), [LAYAR_UTAMA], MINIMUM)
    expect(hasil.batas).toBeNull()
    expect(hasil.maksimal).toBe(true)
  })

  it('tanpa keadaan atau tanpa layar, kembali ke ukuran bawaan', () => {
    expect(rapikanKeadaan(null, [LAYAR_UTAMA], MINIMUM)).toEqual({ batas: null, maksimal: false })
    expect(rapikanKeadaan(keadaan(), [], MINIMUM)).toEqual({ batas: null, maksimal: false })
  })
})

describe('berkas jendela.json', () => {
  it('menulis lalu membaca keadaan yang sama', () => {
    const jalur = join(folder, 'jendela.json')
    tulisKeadaan(jalur, keadaan({ maksimal: true }))
    expect(bacaKeadaan(jalur)).toEqual(keadaan({ maksimal: true }))
  })

  it('berkas tidak ada, JSON rusak, atau isi tidak lengkap dianggap tidak ada keadaan', () => {
    const jalur = join(folder, 'jendela.json')
    expect(bacaKeadaan(jalur)).toBeNull()

    writeFileSync(jalur, '{bukan json', 'utf8')
    expect(bacaKeadaan(jalur)).toBeNull()

    writeFileSync(jalur, JSON.stringify({ x: 10, y: 10, lebar: 800 }), 'utf8')
    expect(bacaKeadaan(jalur)).toBeNull()

    writeFileSync(jalur, JSON.stringify({ x: 10, y: 10, lebar: 0, tinggi: 700 }), 'utf8')
    expect(bacaKeadaan(jalur)).toBeNull()
  })

  it('maksimal hanya true kalau benar-benar boolean true', () => {
    const jalur = join(folder, 'jendela.json')
    writeFileSync(
      jalur,
      JSON.stringify({ x: 1, y: 2, lebar: 900, tinggi: 600, maksimal: 'ya' }),
      'utf8'
    )
    expect(bacaKeadaan(jalur)?.maksimal).toBe(false)
  })
})
