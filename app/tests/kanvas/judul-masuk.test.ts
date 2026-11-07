import { describe, expect, it } from 'vitest'
import { judulBaruDatang } from '../../src/renderer/kanvas/judul-masuk'

describe('judulBaruDatang (T-098)', () => {
  it('benar saat nama bawaan berganti jadi judul', () => {
    expect(judulBaruDatang('Chat baru', 'Viewport kanvas tak geser')).toBe(true)
    expect(judulBaruDatang('Node baru', 'Riset harga')).toBe(true)
  })

  it('salah untuk nama yang sudah berjudul, nama sama, atau kembali ke bawaan', () => {
    expect(judulBaruDatang('Riset harga', 'Riset harga v2')).toBe(false)
    expect(judulBaruDatang('Chat baru', 'Chat baru')).toBe(false)
    expect(judulBaruDatang('Riset harga', 'Chat baru')).toBe(false)
  })

  it('salah saat belum ada nama sebelumnya (kartu baru muncul)', () => {
    expect(judulBaruDatang(null, 'Riset harga')).toBe(false)
  })
})
