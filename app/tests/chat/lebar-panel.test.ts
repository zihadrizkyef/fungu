/** Uji lebar panel samping yang bisa ditarik di tepinya (T-074). */
import { describe, expect, it } from 'vitest'
import {
  batasiLebar,
  LEBAR_PANEL_AWAL,
  LEBAR_PANEL_MIN,
  lebarSaatSeret,
  lebarTersimpan
} from '../../src/renderer/chat/lebar-panel'

describe('lebar panel', () => {
  it('dibatasi minimal 320 px dan maksimal 70% jendela', () => {
    expect(batasiLebar(100, 1200)).toBe(LEBAR_PANEL_MIN)
    expect(batasiLebar(500, 1200)).toBe(500)
    expect(batasiLebar(1200, 1200)).toBe(840)
    expect(batasiLebar(5000, 4000)).toBe(900)
  })

  it('jendela sempit tetap memberi panel selebar minimal', () => {
    expect(batasiLebar(600, 300)).toBe(LEBAR_PANEL_MIN)
  })

  it('menyeret ke kiri melebarkan, ke kanan menyempitkan', () => {
    expect(lebarSaatSeret(440, -60, 1200)).toBe(500)
    expect(lebarSaatSeret(440, 60, 1200)).toBe(380)
    expect(lebarSaatSeret(440, -2000, 1200)).toBe(840)
  })

  it('lebar tersimpan dibaca, nilai rusak/kosong kembali ke bawaan', () => {
    expect(lebarTersimpan('520', 1200)).toBe(520)
    expect(lebarTersimpan(null, 1200)).toBe(LEBAR_PANEL_AWAL)
    expect(lebarTersimpan('', 1200)).toBe(LEBAR_PANEL_AWAL)
    expect(lebarTersimpan('lebar', 1200)).toBe(LEBAR_PANEL_AWAL)
    expect(lebarTersimpan('9999', 1200)).toBe(840)
  })
})
