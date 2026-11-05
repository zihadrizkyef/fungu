/** Uji logika murni palet pencarian Ctrl K (T-052). */
import { describe, expect, it } from 'vitest'
import type { HasilCari, JawabanCari } from '@shared/tipe'
import { geserPilihan, infoCari, keteranganHasil } from '../../src/renderer/kanvas/cari'

const hasil = (parsial: Partial<HasilCari>): HasilCari => ({
  node_id: 1,
  jenis: 'chat',
  nama: 'Chat',
  status: 'nunggu',
  diarsip: null,
  jalur: '',
  cocok: 'nama',
  cuplikan: null,
  ...parsial
})

describe('geserPilihan', () => {
  it('berputar di kedua ujung', () => {
    expect(geserPilihan(0, 1, 3)).toBe(1)
    expect(geserPilihan(2, 1, 3)).toBe(0)
    expect(geserPilihan(0, -1, 3)).toBe(2)
  })

  it('daftar kosong selalu 0', () => {
    expect(geserPilihan(0, 1, 0)).toBe(0)
    expect(geserPilihan(5, -1, 0)).toBe(0)
  })
})

describe('infoCari', () => {
  const jawaban: JawabanCari = { hasil: [], cocok: 1234, total_chat: 5678 }

  it('menyebut jumlah cocok dari seluruh chat dengan angka Indonesia', () => {
    expect(infoCari('login', jawaban, false)).toBe('1.234 cocok dari 5.678 chat')
  })

  it('teks kosong mengajak mengetik', () => {
    expect(infoCari('  ', jawaban, false)).toBe('Belum beres · ketik untuk cari di 5.678 chat')
  })

  it('sebelum jawaban pertama: "Mencari…" saat memuat, kosong bila tidak', () => {
    expect(infoCari('x', null, true)).toBe('Mencari…')
    expect(infoCari('x', null, false)).toBe('')
  })
})

describe('keteranganHasil', () => {
  it('jalur saja untuk kecocokan nama', () => {
    expect(keteranganHasil(hasil({ jalur: 'Kantor › Olsera' }))).toBe('Kantor › Olsera')
  })

  it('cuplikan isi diberi tanda "di percakapan"', () => {
    expect(keteranganHasil(hasil({ jalur: 'Kantor', cocok: 'isi', cuplikan: '…cek token…' }))).toBe(
      'Kantor · di percakapan: …cek token…'
    )
  })

  it('cuplikan ringkasan apa adanya, dan kosong bila tidak ada keduanya', () => {
    expect(keteranganHasil(hasil({ cocok: 'ringkasan', cuplikan: 'Selesai README' }))).toBe(
      'Selesai README'
    )
    expect(keteranganHasil(hasil({}))).toBe('')
  })
})
