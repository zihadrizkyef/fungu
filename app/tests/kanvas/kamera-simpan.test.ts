/** Uji kamera kanvas yang diingat antar sesi (T-164, murni tanpa DOM). */
import { describe, expect, it } from 'vitest'
import {
  KUNCI_KAMERA,
  kameraUntuk,
  kunciKamera,
  teksKamera,
  uraiKamera
} from '../../src/renderer/kanvas/kamera-simpan'

const kam = { x: 120, y: -40, k: 0.8, w: 1000, h: 700 }

describe('kunciKamera', () => {
  it('akar memakai kunci dasar, grup punya kunci sendiri', () => {
    expect(kunciKamera(null)).toBe(KUNCI_KAMERA)
    expect(kunciKamera(7)).toBe(`${KUNCI_KAMERA}:g7`)
  })
})

describe('uraiKamera', () => {
  it('teks yang ditulis teksKamera dibaca kembali utuh', () => {
    expect(uraiKamera(teksKamera(kam))).toEqual(kam)
  })

  it('kosong, rusak, atau bukan objek = null', () => {
    expect(uraiKamera(null)).toBeNull()
    expect(uraiKamera('   ')).toBeNull()
    expect(uraiKamera('{bukan json')).toBeNull()
    expect(uraiKamera('[]')).toBeNull()
    expect(uraiKamera('"halo"')).toBeNull()
  })

  it('bidang kurang atau bukan angka = null', () => {
    expect(uraiKamera('{"x":1,"y":2,"k":1,"w":800}')).toBeNull()
    expect(uraiKamera('{"x":"1","y":2,"k":1,"w":800,"h":600}')).toBeNull()
    expect(uraiKamera('{"x":1,"y":2,"k":null,"w":800,"h":600}')).toBeNull()
    expect(uraiKamera('{"x":1,"y":2,"k":1,"w":0,"h":600}')).toBeNull()
  })

  it('zoom nol/negatif dan angka tak wajar = null', () => {
    expect(uraiKamera('{"x":0,"y":0,"k":0,"w":800,"h":600}')).toBeNull()
    expect(uraiKamera('{"x":0,"y":0,"k":-1,"w":800,"h":600}')).toBeNull()
    expect(uraiKamera('{"x":9999999,"y":0,"k":1,"w":800,"h":600}')).toBeNull()
  })
})

describe('teksKamera', () => {
  it('angka dibulatkan supaya berkas tetap ringkas', () => {
    const isi = JSON.parse(teksKamera({ x: 10.4, y: -3.6, k: 0.123456, w: 999.7, h: 600.2 }))
    expect(isi).toEqual({ x: 10, y: -4, k: 0.1235, w: 1000, h: 600 })
  })
})

describe('kameraUntuk', () => {
  it('layar sama = kamera tidak berubah', () => {
    expect(kameraUntuk(kam, { w: 1000, h: 700 })).toEqual({ x: 120, y: -40, k: 0.8 })
  })

  it('layar lebih sempit: isi bergeser menjaga titik tengah lama', () => {
    expect(kameraUntuk(kam, { w: 600, h: 700 })).toEqual({ x: -80, y: -40, k: 0.8 })
  })

  it('zoom di luar batas dijepit seperti gestur', () => {
    const jauh = kameraUntuk({ ...kam, k: 9 }, { w: 1000, h: 700 })
    expect(jauh.k).toBe(3)
  })
})
