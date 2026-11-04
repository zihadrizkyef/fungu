/** Uji logika murni panel "Semua chat di grup". */
import { describe, expect, it } from 'vitest'
import type { BarisDaftarChat } from '@shared/tipe'
import {
  catatanTab,
  gabungHalaman,
  infoBaris,
  judulBuka,
  labelUmur,
  pesanPulih,
  sisaBaris,
  tanpaBaris,
  teksKosong
} from '../../src/renderer/kanvas/daftar-chat'

const SEKARANG = Date.parse('2026-11-10T12:00:00Z')

function baris(id: number, parsial: Partial<BarisDaftarChat> = {}): BarisDaftarChat {
  return {
    node_id: id,
    nama: `chat ${id}`,
    status: 'nunggu',
    ringkasan: null,
    aktif_terakhir: null,
    diarsip: null,
    jalur: '',
    ...parsial
  }
}

describe('labelUmur', () => {
  it('menyebut hari, minggu, dan bulan', () => {
    expect(labelUmur('2026-11-10T08:00:00Z', SEKARANG)).toBe('hari ini')
    expect(labelUmur('2026-11-09T08:00:00Z', SEKARANG)).toBe('kemarin')
    expect(labelUmur('2026-11-05T12:00:00Z', SEKARANG)).toBe('5 hari lalu')
    expect(labelUmur('2026-10-20T12:00:00Z', SEKARANG)).toBe('3 minggu lalu')
    expect(labelUmur('2026-07-10T12:00:00Z', SEKARANG)).toBe('4 bulan lalu')
  })

  it('membaca format waktu SQLite tanpa zona sebagai UTC', () => {
    expect(labelUmur('2026-11-09 08:00:00', SEKARANG)).toBe('kemarin')
  })

  it('kosong untuk waktu yang tidak ada atau rusak', () => {
    expect(labelUmur(null, SEKARANG)).toBe('')
    expect(labelUmur('bukan waktu', SEKARANG)).toBe('')
  })

  it('waktu di masa depan dianggap hari ini', () => {
    expect(labelUmur('2026-11-12T12:00:00Z', SEKARANG)).toBe('hari ini')
  })
})

describe('infoBaris', () => {
  it('menaruh jalur grup di depan', () => {
    const b = baris(1, { jalur: 'Struk › Printer', aktif_terakhir: '2026-11-09T08:00:00Z' })
    expect(infoBaris(b, 'aktif', SEKARANG)).toBe('Struk › Printer · aktif kemarin')
  })

  it('tab beres memakai kata "beres"', () => {
    const b = baris(1, { aktif_terakhir: '2026-11-05T12:00:00Z' })
    expect(infoBaris(b, 'beres', SEKARANG)).toBe('beres 5 hari lalu')
  })

  it('tanpa waktu tetap terbaca', () => {
    expect(infoBaris(baris(1), 'aktif', SEKARANG)).toBe('belum ada kabar')
    expect(infoBaris(baris(1), 'beres', SEKARANG)).toBe('beres')
  })
})

describe('teks tab', () => {
  it('catatan menyebut batas kanvas dan jumlah per halaman', () => {
    expect(catatanTab('aktif')).toContain('8')
    expect(catatanTab('aktif')).toContain('30')
    expect(catatanTab('arsip')).toContain('30')
  })

  it('teks kosong mengikuti saringan', () => {
    expect(teksKosong('aktif', true)).toBe('Tidak ada yang cocok.')
    expect(teksKosong('arsip', false)).toBe('Arsip masih kosong.')
  })
})

describe('halaman', () => {
  it('sisa tidak pernah negatif', () => {
    expect(sisaBaris(35, 30)).toBe(5)
    expect(sisaBaris(30, 31)).toBe(0)
  })

  it('menggabung halaman tanpa baris ganda', () => {
    const hasil = gabungHalaman([baris(1), baris(2)], [baris(2), baris(3)])
    expect(hasil.map((b) => b.node_id)).toEqual([1, 2, 3])
  })
})

describe('buka chat dari baris (T-062)', () => {
  it('judul tombol menyebut nama chat', () => {
    expect(judulBuka('Laporan')).toBe('Buka chat “Laporan”')
    expect(judulBuka('  Laporan  ')).toBe('Buka chat “Laporan”')
  })

  it('nama kosong tetap terbaca', () => {
    expect(judulBuka('   ')).toBe('Buka chat “tanpa nama”')
  })
})

describe('pulihkan dari arsip (T-067)', () => {
  it('baris yang dipulihkan hilang dari daftar', () => {
    const hasil = tanpaBaris([baris(1), baris(2), baris(3)], 2)
    expect(hasil.map((b) => b.node_id)).toEqual([1, 3])
  })

  it('kabar menyebut status baru hanya kalau tadinya beres', () => {
    expect(pesanPulih('Laporan', true)).toContain('sebagai Nunggu')
    expect(pesanPulih('Laporan', false)).not.toContain('Nunggu')
    expect(pesanPulih('Laporan', false)).toContain('Laporan')
  })
})
