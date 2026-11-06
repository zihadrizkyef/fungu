import { describe, expect, it } from 'vitest'
import { jumlahAktif, SARINGAN_AWAL } from '../../src/renderer/kanvas/saringan'

describe('jumlahAktif', () => {
  it('nol saat semua mati', () => {
    expect(jumlahAktif(SARINGAN_AWAL)).toBe(0)
  })
  it('menghitung saringan yang menyala', () => {
    expect(jumlahAktif({ fokus: true, beres: false, perlu: true })).toBe(2)
    expect(jumlahAktif({ fokus: true, beres: true, perlu: true })).toBe(3)
  })
})
