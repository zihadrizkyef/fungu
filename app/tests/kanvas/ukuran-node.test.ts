/** Uji aturan ubah ukuran kartu dengan mouse (T-092). */
import { describe, expect, it } from 'vitest'
import { adalahSisi, ubahUkuran } from '../../src/renderer/kanvas/ukuran-node'

const awal = { x: 100, y: 50, w: 300, h: 100 }
const isi = (): number => 72

describe('ubahUkuran', () => {
  it('tepi kanan/bawah: sisi kiri/atas diam', () => {
    const { kotak } = ubahUkuran(awal, 'se', 40, 30, null, isi)
    expect(kotak).toEqual({ x: 100, y: 50, w: 340, h: 130 })
  })
  it('tepi kiri/atas: sisi kanan/bawah diam, posisi ikut bergeser', () => {
    const { kotak } = ubahUkuran(awal, 'nw', 60, 20, null, isi)
    expect(kotak).toEqual({ x: 160, y: 70, w: 240, h: 80 })
    expect(kotak.x + kotak.w).toBe(awal.x + awal.w)
    expect(kotak.y + kotak.h).toBe(awal.y + awal.h)
  })
  it('lebar tidak kurang dari batas minimum', () => {
    expect(ubahUkuran(awal, 'e', -500, 0, null, isi).kotak.w).toBe(190)
    const kiri = ubahUkuran(awal, 'w', 500, 0, null, isi).kotak
    expect(kiri.w).toBe(190)
    expect(kiri.x + kiri.w).toBe(400)
  })
  it('tinggi tidak kurang dari isi, dan sisi bawah tetap diam saat tepi atas ditekan', () => {
    const r = ubahUkuran(awal, 'n', 0, 90, null, () => 88)
    expect(r.kotak.h).toBe(88)
    expect(r.kotak.y + r.kotak.h).toBe(awal.y + awal.h)
    expect(r.tinggi).toBeNull()
  })
  it('tinggi yang ditarik lebih besar dari isi disimpan', () => {
    expect(ubahUkuran(awal, 's', 0, 60, null, isi).tinggi).toBe(160)
  })
  it('menarik lebar saja mempertahankan tinggi yang pernah diatur', () => {
    const r = ubahUkuran({ ...awal, h: 200 }, 'e', 30, 0, 200, isi)
    expect(r.kotak.h).toBe(200)
    expect(r.tinggi).toBe(200)
  })
  it('adalahSisi hanya menerima delapan sisi', () => {
    expect(adalahSisi('ne')).toBe(true)
    expect(adalahSisi('x')).toBe(false)
  })
})
