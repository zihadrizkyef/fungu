import { describe, expect, it } from 'vitest'
import { bacaModeIzin, DAFTAR_MODE_IZIN, MODE_IZIN } from '../../src/renderer/chat/mode-izin'

describe('bacaModeIzin', () => {
  it('mode dikenal dipertahankan, selain itu "Tanya dulu"', () => {
    expect(bacaModeIzin('terima_edit')).toBe('terima_edit')
    expect(bacaModeIzin('rencana')).toBe('rencana')
    expect(bacaModeIzin('auto')).toBe('auto')
    expect(bacaModeIzin('bypass')).toBe('bypass')
    expect(bacaModeIzin('standard')).toBe('tanya_dulu')
    expect(bacaModeIzin(null)).toBe('tanya_dulu')
  })

  it('tiap mode punya nama yang enak dibaca', () => {
    for (const m of DAFTAR_MODE_IZIN) expect(MODE_IZIN[m].nama).not.toBe('')
  })
})
