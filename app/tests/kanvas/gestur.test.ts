/** Uji aturan gestur kanvas (murni, tanpa DOM). */
import { describe, expect, it } from 'vitest'
import {
  rodaMouse,
  sesuaikanUkuran,
  terapkanRoda,
  ZOOM_MAX,
  ZOOM_MIN,
  zoomDi,
  type InputRoda,
  type Kamera
} from '../../src/renderer/kanvas/gestur'

const kam: Kamera = { x: 100, y: 50, k: 1 }

function roda(parsial: Partial<InputRoda>): InputRoda {
  return {
    deltaX: 0,
    deltaY: 0,
    deltaMode: 0,
    ctrlKey: false,
    shiftKey: false,
    px: 0,
    py: 0,
    ...parsial
  }
}

describe('sesuaikanUkuran', () => {
  it('layar menyempit: isi bergeser ke kiri setengah selisih lebar', () => {
    const baru = sesuaikanUkuran(kam, { w: 1000, h: 700 }, { w: 560, h: 700 })
    expect(baru).toEqual({ x: -120, y: 50, k: 1 })
  })
  it('layar melebar lagi: isi kembali ke tempat semula', () => {
    const sempit = sesuaikanUkuran(kam, { w: 1000, h: 700 }, { w: 560, h: 700 })
    expect(sesuaikanUkuran(sempit, { w: 560, h: 700 }, { w: 1000, h: 700 })).toEqual(kam)
  })
  it('titik dunia di tengah layar tetap di tengah, zoom tidak berubah', () => {
    const k2: Kamera = { x: 40, y: 10, k: 0.5 }
    const baru = sesuaikanUkuran(k2, { w: 900, h: 600 }, { w: 500, h: 400 })
    const tengahDulu = (900 / 2 - k2.x) / k2.k
    const tengahKini = (500 / 2 - baru.x) / baru.k
    expect(tengahKini).toBeCloseTo(tengahDulu)
    expect((400 / 2 - baru.y) / baru.k).toBeCloseTo((600 / 2 - k2.y) / k2.k)
    expect(baru.k).toBe(0.5)
  })
})

describe('rodaMouse', () => {
  it('kelipatan besar bulat tanpa deltaX = mouse', () => {
    expect(rodaMouse({ deltaX: 0, deltaY: 100, deltaMode: 0 })).toBe(true)
    expect(rodaMouse({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(true)
  })
  it('delta kecil atau berkoma = trackpad', () => {
    expect(rodaMouse({ deltaX: 0, deltaY: 4.5, deltaMode: 0 })).toBe(false)
    expect(rodaMouse({ deltaX: 12, deltaY: 100, deltaMode: 0 })).toBe(false)
  })
})

describe('terapkanRoda', () => {
  it('mouse: roda biasa menggeser vertikal', () => {
    const h = terapkanRoda(kam, roda({ deltaY: 100 }))
    expect(h).toEqual({ x: 100, y: -50, k: 1 })
  })
  it('mouse: Shift+roda menggeser horizontal (deltaY maupun deltaX)', () => {
    expect(terapkanRoda(kam, roda({ deltaY: 100, shiftKey: true }))).toEqual({ x: 0, y: 50, k: 1 })
    expect(terapkanRoda(kam, roda({ deltaX: 100, shiftKey: true }))).toEqual({ x: 0, y: 50, k: 1 })
  })
  it('trackpad: dua jari menggeser ke segala arah', () => {
    expect(terapkanRoda(kam, roda({ deltaX: 7.5, deltaY: -3.5 }))).toEqual({
      x: 92.5,
      y: 53.5,
      k: 1
    })
  })
  it('Ctrl+roda zoom di titik kursor (titik itu tidak bergeser)', () => {
    const h = terapkanRoda(kam, roda({ deltaY: -100, ctrlKey: true, px: 300, py: 200 }))
    expect(h.k).toBeGreaterThan(1)
    // titik dunia di bawah kursor sebelum & sesudah harus sama
    expect((300 - kam.x) / kam.k).toBeCloseTo((300 - h.x) / h.k)
    expect((200 - kam.y) / kam.k).toBeCloseTo((200 - h.y) / h.k)
  })
  it('pinch trackpad (Ctrl + delta kecil) zoom keluar saat deltaY positif', () => {
    expect(terapkanRoda(kam, roda({ deltaY: 5.5, ctrlKey: true })).k).toBeLessThan(1)
  })
  it('zoom dibatasi', () => {
    expect(zoomDi(kam, 1000, 0, 0).k).toBe(ZOOM_MAX)
    expect(zoomDi(kam, 0.0001, 0, 0).k).toBe(ZOOM_MIN)
  })
})
