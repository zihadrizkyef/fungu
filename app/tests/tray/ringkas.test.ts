import { describe, expect, it } from 'vitest'
import {
  barisStatusTray,
  pesanKeluar,
  ringkasDari,
  tooltipTray,
  type RingkasChat
} from '../../src/main/tray/ringkas'

const kosong: RingkasChat = { jalan: 0, butuh: 0, kendala: 0 }

describe('ringkasDari', () => {
  it('mengambil tiga status yang dipakai tray, sisanya diabaikan', () => {
    const r = ringkasDari({ jalan: 2, butuh_kamu: 1, kendala: 3, nunggu: 9, beres: 40 })
    expect(r).toEqual({ jalan: 2, butuh: 1, kendala: 3 })
  })

  it('status yang tidak ada dihitung nol', () => {
    expect(ringkasDari({})).toEqual(kosong)
  })
})

describe('tooltipTray', () => {
  it('tanpa chat aktif hanya nama aplikasi', () => {
    expect(tooltipTray(kosong)).toBe('Fungu Legacy')
  })

  it('butuh kamu didahulukan di atas yang lain', () => {
    expect(tooltipTray({ jalan: 3, butuh: 1, kendala: 2 })).toBe('Fungu Legacy · 1 butuh kamu')
  })

  it('kendala di atas jalan', () => {
    expect(tooltipTray({ jalan: 3, butuh: 0, kendala: 2 })).toBe('Fungu Legacy · 2 ada kendala')
  })

  it('jalan saja', () => {
    expect(tooltipTray({ jalan: 2, butuh: 0, kendala: 0 })).toBe('Fungu Legacy · 2 chat jalan')
  })
})

describe('barisStatusTray', () => {
  it('menggabungkan semua angka yang bukan nol', () => {
    expect(barisStatusTray({ jalan: 2, butuh: 1, kendala: 1 })).toBe(
      '2 jalan · 1 butuh kamu · 1 ada kendala'
    )
  })

  it('kalau semuanya nol memberi kalimat tenang', () => {
    expect(barisStatusTray(kosong)).toBe('Tidak ada chat yang sedang jalan')
  })

  it('hanya butuh kamu', () => {
    expect(barisStatusTray({ jalan: 0, butuh: 3, kendala: 0 })).toBe('3 butuh kamu')
  })
})

describe('pesanKeluar', () => {
  it('tidak bertanya kalau tidak ada chat yang bekerja', () => {
    expect(pesanKeluar(kosong)).toBeNull()
    expect(pesanKeluar({ jalan: 0, butuh: 2, kendala: 1 })).toBeNull()
  })

  it('bertanya dengan jumlah chat yang tepat (tunggal dan jamak)', () => {
    expect(pesanKeluar({ jalan: 1, butuh: 0, kendala: 0 })?.isi).toContain('1 chat masih bekerja')
    expect(pesanKeluar({ jalan: 3, butuh: 0, kendala: 0 })?.isi).toContain('3 chat masih bekerja')
  })

  it('judulnya singkat sebagai judul dialog', () => {
    expect(pesanKeluar({ jalan: 1, butuh: 0, kendala: 0 })?.judul).toBe('Keluar Fungu Legacy?')
  })
})
