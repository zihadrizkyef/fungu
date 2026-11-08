/** Uji penempelan gulir panel chat (T-114). */
import { describe, expect, it } from 'vitest'
import { diDasar, TOLERANSI_DASAR } from '../../src/renderer/chat/gulir'

describe('gulir panel chat', () => {
  it('di dasar saat sisa jarak ke bawah nol', () => {
    expect(diDasar(600, 1000, 400)).toBe(true)
  })

  it('masih dianggap dasar dalam batas toleransi', () => {
    expect(diDasar(600 - TOLERANSI_DASAR, 1000, 400)).toBe(true)
  })

  it('bukan dasar begitu user menggeser lebih jauh dari toleransi', () => {
    expect(diDasar(600 - TOLERANSI_DASAR - 1, 1000, 400)).toBe(false)
    expect(diDasar(0, 4000, 400)).toBe(false)
  })

  it('isi belum melebihi kotak: selalu di dasar', () => {
    expect(diDasar(0, 300, 400)).toBe(true)
  })
})
