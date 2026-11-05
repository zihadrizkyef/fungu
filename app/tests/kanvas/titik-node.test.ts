/** Uji letak node baru dari klik di kanvas (T-073). */
import { describe, expect, it } from 'vitest'
import { offsetKeTitik, titikDunia } from '../../src/renderer/kanvas/titik-node'

describe('titikDunia', () => {
  it('membalik transform kamera (geser + zoom)', () => {
    expect(titikDunia({ x: 100, y: 50, k: 2 }, 300, 250)).toEqual({ x: 100, y: 100 })
  })

  it('kamera netral: posisi layar = posisi dunia', () => {
    expect(titikDunia({ x: 0, y: 0, k: 1 }, 42, 17)).toEqual({ x: 42, y: 17 })
  })

  it('negatif saat kanvas digeser melewati titik itu', () => {
    expect(titikDunia({ x: 400, y: 300, k: 0.5 }, 100, 100)).toEqual({ x: -600, y: -400 })
  })
})

describe('offsetKeTitik', () => {
  it('membuat pusat kotak jatuh di titik tujuan', () => {
    const kotak = { x: 50, y: 20, w: 200, h: 48 }
    const g = offsetKeTitik(kotak, { x: 300, y: 200 })
    expect(g).toEqual({ x: 150, y: 156 })
    expect(kotak.x + g.x + kotak.w / 2).toBe(300)
    expect(kotak.y + g.y + kotak.h / 2).toBe(200)
  })

  it('nol kalau kotak sudah tepat di titik itu', () => {
    expect(offsetKeTitik({ x: 100, y: 100, w: 40, h: 20 }, { x: 120, y: 110 })).toEqual({
      x: 0,
      y: 0
    })
  })
})
