/** Uji aturan tema terang/gelap (T-027). */
import { describe, expect, it } from 'vitest'
import { judulTema, labelTema, temaBerikut, temaDari } from '../../src/renderer/tema/tema'

describe('tema', () => {
  it('nilai tersimpan yang tidak dikenal jatuh ke terang', () => {
    expect(temaDari('gelap')).toBe('gelap')
    expect(temaDari('terang')).toBe('terang')
    expect(temaDari(null)).toBe('terang')
    expect(temaDari('biru')).toBe('terang')
  })

  it('tombol berganti bolak-balik', () => {
    expect(temaBerikut('terang')).toBe('gelap')
    expect(temaBerikut('gelap')).toBe('terang')
  })

  it('label dan judul menyebut tema tujuan', () => {
    expect(labelTema('terang')).toContain('Gelap')
    expect(labelTema('gelap')).toContain('Terang')
    expect(judulTema('terang')).toBe('Ganti ke mode gelap')
    expect(judulTema('gelap')).toBe('Ganti ke mode terang')
  })
})
