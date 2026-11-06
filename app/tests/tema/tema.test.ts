/** Uji aturan tema: selalu mengikuti sistem (T-093). */
import { describe, expect, it } from 'vitest'
import { temaSistem } from '../../src/renderer/tema/tema'

describe('tema', () => {
  it('mengikuti tema sistem operasi', () => {
    expect(temaSistem(true)).toBe('gelap')
    expect(temaSistem(false)).toBe('terang')
  })
})
