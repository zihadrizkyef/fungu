import { describe, expect, it } from 'vitest'
import {
  bacaModeIzin,
  DAFTAR_MODE_IZIN,
  DAFTAR_MODE_IZIN_LOOP,
  daftarModeIzin,
  MODE_IZIN
} from '../../src/renderer/chat/mode-izin'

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

describe('daftarModeIzin', () => {
  it('Claude memakai lima mode, termasuk Bypass', () => {
    expect(daftarModeIzin('cli_claude')).toEqual(DAFTAR_MODE_IZIN)
    expect(daftarModeIzin('cli_claude_custom')).toEqual(DAFTAR_MODE_IZIN)
  })

  it('loop Fungu (openai_compat) tanpa Bypass karena sama dengan Auto', () => {
    expect(daftarModeIzin('openai_compat')).toEqual(DAFTAR_MODE_IZIN_LOOP)
    expect(daftarModeIzin('openai_compat')).not.toContain('bypass')
  })

  it('warisan grup yang memakai Bypass tetap bisa dipilih (tidak hilang dari chip)', () => {
    expect(daftarModeIzin('openai_compat', 'bypass')).toContain('bypass')
  })

  it('provider yang belum punya aturan izin tidak menampilkan chip', () => {
    expect(daftarModeIzin('cli_opencode')).toEqual([])
    expect(daftarModeIzin('cli_commandcode')).toEqual([])
    expect(daftarModeIzin(null)).toEqual([])
  })
})
