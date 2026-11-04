/** Uji logika seret node (murni) dan penyimpanan offset di repo. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as repo from '../../src/main/db/node-repo'
import {
  AMBANG_SERET_PX,
  bulatkanGeser,
  hitungGeser,
  lewatAmbang,
  terapkanGeser,
  yangDigeser
} from '../../src/renderer/kanvas/seret-node'
import type { TataLetak } from '../../src/renderer/kanvas/tata-letak'

const tata = (): TataLetak => ({
  kotak: new Map([
    [1, { x: 0, y: 0, w: 200, h: 48 }],
    [2, { x: 280, y: 10, w: 270, h: 74 }]
  ]),
  sambungan: [[1, 2]],
  lebar: 550,
  tinggi: 84
})

describe('seret node: ambang dan hitung', () => {
  it('gerak sampai ambang masih dianggap klik', () => {
    expect(lewatAmbang(AMBANG_SERET_PX, 0)).toBe(false)
    expect(lewatAmbang(2, 2)).toBe(false)
    expect(lewatAmbang(3, 3)).toBe(true)
  })

  it('gerak layar dibagi zoom, ditambah offset awal', () => {
    expect(hitungGeser({ x: 10, y: -5 }, 100, 50, 2)).toEqual({ x: 60, y: 20 })
    expect(hitungGeser({ x: 0, y: 0 }, 30, -30, 0.5)).toEqual({ x: 60, y: -60 })
  })

  it('dibulatkan 0,1 px', () => {
    expect(bulatkanGeser({ x: 1.2345, y: -9.876 })).toEqual({ x: 1.2, y: -9.9 })
  })
})

describe('terapkanGeser', () => {
  it('menggeser hanya node yang punya offset, anak tidak ikut', () => {
    const hasil = terapkanGeser(tata(), new Map([[1, { x: 15, y: -4 }]]))
    expect(hasil.kotak.get(1)).toEqual({ x: 15, y: -4, w: 200, h: 48 })
    expect(hasil.kotak.get(2)).toEqual({ x: 280, y: 10, w: 270, h: 74 })
  })

  it('ukuran total dan sambungan tetap, tata dasar tidak diubah', () => {
    const dasar = tata()
    const hasil = terapkanGeser(dasar, new Map([[2, { x: 100, y: 100 }]]))
    expect(hasil.lebar).toBe(550)
    expect(hasil.tinggi).toBe(84)
    expect(hasil.sambungan).toEqual([[1, 2]])
    expect(dasar.kotak.get(2)).toEqual({ x: 280, y: 10, w: 270, h: 74 })
  })

  it('tanpa offset mengembalikan tata yang sama', () => {
    const dasar = tata()
    expect(terapkanGeser(dasar, new Map())).toBe(dasar)
  })

  it('id yang tidak ada di tata diabaikan', () => {
    const hasil = terapkanGeser(tata(), new Map([[99, { x: 5, y: 5 }]]))
    expect(hasil.kotak.size).toBe(2)
  })
})

describe('simpan geser_x/y di repo', () => {
  beforeEach(() => bukaDb(':memory:'))
  afterEach(() => tutupDb())

  it('offset tersimpan dan terbaca lagi lewat pohon', () => {
    const grup = repo.buatNode({ jenis: 'grup', nama: 'Kerjaan' })
    expect(grup.geser_x).toBe(0)
    const baru = repo.ubahNode(grup.id, { geser_x: 42.5, geser_y: -17.3 })
    expect(baru).toMatchObject({ geser_x: 42.5, geser_y: -17.3 })
    const dariPohon = repo.ambilPohon().find((n) => n.id === grup.id)
    expect(dariPohon).toMatchObject({ geser_x: 42.5, geser_y: -17.3 })
  })

  it('mengubah geser tidak menyentuh kolom lain', () => {
    const chat = repo.buatNode({ jenis: 'chat', nama: 'Diskon', bintang: 1 })
    const baru = repo.ubahNode(chat.id, { geser_y: 9 })
    expect(baru).toMatchObject({ nama: 'Diskon', bintang: 1, geser_x: 0, geser_y: 9 })
  })

  it('yangDigeser hanya mengembalikan node dengan offset (T-066)', () => {
    const a = repo.buatNode({ jenis: 'grup', nama: 'A' })
    const b = repo.buatNode({ jenis: 'chat', nama: 'B' })
    repo.buatNode({ jenis: 'chat', nama: 'C' })
    repo.ubahNode(a.id, { geser_x: 0, geser_y: -12 })
    repo.ubahNode(b.id, { geser_x: 5, geser_y: 5 })
    expect(yangDigeser(repo.ambilPohon()).map((n) => n.nama)).toEqual(['A', 'B'])
    repo.ubahNode(a.id, { geser_x: 0, geser_y: 0 })
    expect(yangDigeser(repo.ambilPohon()).map((n) => n.nama)).toEqual(['B'])
  })
})
