/** Uji draf per chat, riwayat prompt, dan urutan Esc di komposer (T-127, GAP-FITUR A01–A04). */
import { describe, expect, it } from 'vitest'
import {
  BATAS_RIWAYAT,
  bolehAmbilRiwayat,
  bacaDraf,
  bacaRiwayat,
  drafTerlama,
  drafUntukDisimpan,
  kunciDraf,
  kunciRiwayat,
  labelWaktu,
  layakSimpanDraf,
  pindahRiwayat,
  sasaranEsc,
  tambahRiwayat,
  UMUR_DRAF_MS
} from '../../src/renderer/chat/komposer'

/** Waktu lokal tetap supaya hasil label tidak tergantung jam saat tes jalan. */
const SEKARANG = new Date(2026, 10, 9, 14, 30).getTime()
const jam = (h: number, m = 0, tgl = 9): number => new Date(2026, 10, tgl, h, m).getTime()

describe('draf per chat', () => {
  it('kunci penyimpanan memakai id chat', () => {
    expect(kunciDraf(12)).toBe('fungu:draf:12')
    expect(kunciRiwayat(12)).toBe('fungu:riwayat:12')
    expect(kunciDraf(12)).not.toBe(kunciDraf(13))
  })

  it('kotak kosong tidak disimpan, isi asli disimpan apa adanya', () => {
    expect(layakSimpanDraf('   ')).toBe(false)
    expect(drafUntukDisimpan('  \n ', SEKARANG)).toBeNull()
    expect(drafUntukDisimpan('cek izin dulu', SEKARANG)).toBe(
      JSON.stringify({ teks: 'cek izin dulu', waktu: SEKARANG })
    )
    // Spasi di ujung teks tidak dipangkas: yang diketik user dipertahankan.
    expect(JSON.parse(drafUntukDisimpan('  halo  ', SEKARANG) ?? '{}')).toEqual({
      teks: '  halo  ',
      waktu: SEKARANG
    })
  })

  it('draf dibaca kembali, rusak atau kedaluwarsa 30 hari dianggap tidak ada', () => {
    const isi = drafUntukDisimpan('lanjut besok', SEKARANG)
    expect(bacaDraf(isi, SEKARANG)).toEqual({ teks: 'lanjut besok', waktu: SEKARANG })
    // Tepat di batas 30 hari masih hidup; lewat sedikit sudah dibuang.
    expect(bacaDraf(isi, SEKARANG + UMUR_DRAF_MS)).not.toBeNull()
    expect(bacaDraf(isi, SEKARANG + UMUR_DRAF_MS + 1)).toBeNull()
  })

  it('nilai tersimpan yang tidak masuk akal tidak bikin panel rusak', () => {
    expect(bacaDraf(null, SEKARANG)).toBeNull()
    expect(bacaDraf('', SEKARANG)).toBeNull()
    expect(bacaDraf('bukan json', SEKARANG)).toBeNull()
    expect(bacaDraf('[]', SEKARANG)).toBeNull()
    expect(bacaDraf('{"teks":"   ","waktu":1}', SEKARANG)).toBeNull()
    expect(bacaDraf('{"teks":"halo"}', SEKARANG)).toBeNull()
    expect(bacaDraf('{"teks":"halo","waktu":"kemarin"}', SEKARANG)).toBeNull()
  })

  it('draf terlama diurut paling depan untuk dibuang saat penyimpanan penuh', () => {
    const entri = [
      { kunci: 'fungu:draf:3', waktu: 300 },
      { kunci: 'fungu:draf:1', waktu: 100 },
      { kunci: 'fungu:draf:2', waktu: 200 }
    ]
    expect(drafTerlama(entri)).toEqual(['fungu:draf:1', 'fungu:draf:2', 'fungu:draf:3'])
    // Daftar aslinya tidak diacak.
    expect(entri.map((e) => e.kunci)).toEqual(['fungu:draf:3', 'fungu:draf:1', 'fungu:draf:2'])
    expect(drafTerlama([])).toEqual([])
  })
})

describe('riwayat prompt', () => {
  it('prompt terkirim masuk ke depan, teks sama dipindah bukan digandakan', () => {
    const a = tambahRiwayat([], '  halo  ', SEKARANG)
    expect(a).toEqual([{ teks: 'halo', waktu: SEKARANG }])
    const b = tambahRiwayat(a, 'cek tes', SEKARANG + 1000)
    expect(b.map((x) => x.teks)).toEqual(['cek tes', 'halo'])
    const c = tambahRiwayat(b, 'halo', SEKARANG + 2000)
    expect(c).toEqual([
      { teks: 'halo', waktu: SEKARANG + 2000 },
      { teks: 'cek tes', waktu: SEKARANG + 1000 }
    ])
    // Isi kosong tidak menambah baris.
    expect(tambahRiwayat(c, '   ', SEKARANG + 3000)).toEqual(c)
  })

  it('riwayat disimpan paling banyak 30 prompt terakhir', () => {
    let daftar: { teks: string; waktu: number }[] = []
    for (let i = 0; i < 40; i++) daftar = tambahRiwayat(daftar, `pesan ${i}`, SEKARANG + i)
    expect(daftar).toHaveLength(BATAS_RIWAYAT)
    expect(daftar[0]?.teks).toBe('pesan 39')
    expect(daftar[BATAS_RIWAYAT - 1]?.teks).toBe('pesan 10')
    // Batas bisa diperkecil untuk keperluan lain.
    expect(tambahRiwayat(daftar, 'baru', SEKARANG, 2)).toHaveLength(2)
  })

  it('riwayat dibaca dari penyimpanan; baris rusak dibuang', () => {
    expect(bacaRiwayat(null)).toEqual([])
    expect(bacaRiwayat('bukan json')).toEqual([])
    expect(bacaRiwayat('{}')).toEqual([])
    expect(
      bacaRiwayat(
        JSON.stringify([
          { teks: 'satu', waktu: 10 },
          { teks: '   ', waktu: 11 },
          { teks: 'dua' },
          { waktu: 12 },
          'bukan entri',
          null,
          { teks: 'tiga', waktu: 13 }
        ])
      )
    ).toEqual([
      { teks: 'satu', waktu: 10 },
      { teks: 'tiga', waktu: 13 }
    ])
  })

  it('panah ↑ hanya mengambil alih di awal baris pertama tanpa pilihan', () => {
    expect(bolehAmbilRiwayat(0, 0, false)).toBe(true)
    expect(bolehAmbilRiwayat(0, 0, true)).toBe(false)
    expect(bolehAmbilRiwayat(3, 0, false)).toBe(false)
    expect(bolehAmbilRiwayat(0, 4, false)).toBe(false)
  })

  it('panah ↑ ↓ berpindah baris dan kembali ke draf', () => {
    expect(pindahRiwayat(null, 1, 3)).toBe(0)
    expect(pindahRiwayat(0, 1, 3)).toBe(1)
    expect(pindahRiwayat(2, 1, 3)).toBe(2)
    expect(pindahRiwayat(2, -1, 3)).toBe(1)
    // Dari prompt terbaru turun = kembali ke kotak tulis; turun lagi menutup daftar.
    expect(pindahRiwayat(0, -1, 3)).toBeNull()
    expect(pindahRiwayat(null, -1, 3)).toBe('tutup')
    // Daftar kosong tidak bisa dibuka.
    expect(pindahRiwayat(null, 1, 0)).toBeNull()
  })

  it('waktu relatif riwayat dan draf', () => {
    expect(labelWaktu(SEKARANG - 5_000, SEKARANG)).toBe('baru saja')
    expect(labelWaktu(SEKARANG - 5 * 60_000, SEKARANG)).toBe('5 mnt lalu')
    expect(labelWaktu(SEKARANG - 59 * 60_000, SEKARANG)).toBe('59 mnt lalu')
    expect(labelWaktu(jam(12, 30), SEKARANG)).toBe('12:30')
    expect(labelWaktu(jam(9, 5), SEKARANG)).toBe('09:05')
    expect(labelWaktu(jam(14, 0, 8), SEKARANG)).toBe('kemarin')
    expect(labelWaktu(jam(14, 0, 6), SEKARANG)).toBe('3 hari lalu')
    expect(labelWaktu(new Date(2026, 9, 30, 10, 0).getTime(), SEKARANG)).toBe('30 Okt')
  })
})

describe('urutan Esc', () => {
  it('lapisan terbuka ditutup dulu, agent dihentikan paling akhir', () => {
    const dasar = { pemicu: false, riwayat: false, dialog: false, jalan: true }
    expect(sasaranEsc({ ...dasar, pemicu: true, riwayat: true, dialog: true })).toBe('pemicu')
    expect(sasaranEsc({ ...dasar, riwayat: true, dialog: true })).toBe('riwayat')
    expect(sasaranEsc({ ...dasar, dialog: true })).toBe('dialog')
    expect(sasaranEsc(dasar)).toBe('hentikan')
    expect(sasaranEsc({ ...dasar, jalan: false })).toBe('abaikan')
  })
})
