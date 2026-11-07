/** Uji teks salinan ID chat (T-096). */
import { describe, expect, it } from 'vitest'
import { labelIdChat, teksIdChat, teksUntukAgent } from '../../src/renderer/chat/id-chat'

describe('id chat', () => {
  it('ID polos dan label', () => {
    expect(teksIdChat(42)).toBe('42')
    expect(labelIdChat(42)).toBe('#42')
  })

  it('teks untuk agent memuat id, nama, dan perintah bedah dengan id yang sama', () => {
    const t = teksUntukAgent(3, 'Viewport node tidak geser')
    expect(t).toContain('#3')
    expect(t).toContain('“Viewport node tidak geser”')
    expect(t).toContain('node scripts/bedah-chat.js 3')
  })

  it('nama dirapikan: spasi berlebih dan baris baru jadi satu spasi, nama kosong diberi pengganti', () => {
    expect(teksUntukAgent(1, '  a\n  b ')).toContain('“a b”')
    expect(teksUntukAgent(1, '   ')).toContain('“tanpa nama”')
  })
})
