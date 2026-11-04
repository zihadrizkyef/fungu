import { describe, expect, it } from 'vitest'
import {
  campurKamera,
  DURASI_MS,
  easeInOut,
  kemajuan,
  samaKamera
} from '../../src/renderer/kanvas/animasi'

describe('easeInOut', () => {
  it('mulai di 0, selesai di 1, tengah di 0,5', () => {
    expect(easeInOut(0)).toBe(0)
    expect(easeInOut(1)).toBe(1)
    expect(easeInOut(0.5)).toBeCloseTo(0.5)
  })
  it('naik terus dan dijepit ke 0..1', () => {
    let sebelum = 0
    for (let t = 0.05; t <= 1; t += 0.05) {
      const v = easeInOut(t)
      expect(v).toBeGreaterThanOrEqual(sebelum)
      sebelum = v
    }
    expect(easeInOut(-1)).toBe(0)
    expect(easeInOut(2)).toBe(1)
  })
})

describe('kemajuan', () => {
  it('menghitung proporsi dan menjepit', () => {
    expect(kemajuan(DURASI_MS / 2)).toBeCloseTo(0.5)
    expect(kemajuan(DURASI_MS * 3)).toBe(1)
    expect(kemajuan(-5)).toBe(0)
  })
  it('durasi 0 langsung selesai', () => {
    expect(kemajuan(0, 0)).toBe(1)
  })
})

describe('campurKamera', () => {
  const a = { x: 0, y: 0, k: 1 }
  const b = { x: 100, y: -50, k: 4 }
  it('ujung-ujungnya sama dengan masukan', () => {
    expect(campurKamera(a, b, 0)).toEqual(a)
    expect(campurKamera(a, b, 1)).toEqual(b)
  })
  it('zoom diinterpolasi geometris', () => {
    const t = campurKamera(a, b, 0.5)
    expect(t.x).toBe(50)
    expect(t.y).toBe(-25)
    expect(t.k).toBeCloseTo(2)
  })
  it('samaKamera membandingkan semua nilai', () => {
    expect(samaKamera(a, { ...a })).toBe(true)
    expect(samaKamera(a, b)).toBe(false)
  })
})
