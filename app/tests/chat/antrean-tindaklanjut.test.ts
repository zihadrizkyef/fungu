/**
 * Uji logika murni T-128: urut antrean (A14), mode tindak lanjut (A16), banner gagal (A18),
 * dan kartu saran chat kosong (A08).
 */
import { describe, expect, it } from 'vitest'
import {
  aksiEnter,
  alasanGalat,
  bacaTindakLanjut,
  cuplikGagal,
  geserAntre,
  indeksJatuh,
  judulHapusAntre,
  kunciTindakLanjut,
  modeTindakLanjut,
  pindahAntre,
  saranPrompt,
  TINDAK_LANJUT_BAWAAN
} from '../../src/renderer/chat/komposer'

const antre = (...teks: string[]): { teks: string; lampiran: [] }[] =>
  teks.map((t) => ({ teks: t, lampiran: [] as [] }))

describe('urut antrean (A14)', () => {
  it('memindah item ke bawah dan ke atas tanpa mengubah daftar asli', () => {
    const asli = antre('satu', 'dua', 'tiga')
    expect(pindahAntre(asli, 0, 2).map((t) => t.teks)).toEqual(['dua', 'satu', 'tiga'])
    expect(pindahAntre(asli, 0, 3).map((t) => t.teks)).toEqual(['dua', 'tiga', 'satu'])
    expect(pindahAntre(asli, 2, 0).map((t) => t.teks)).toEqual(['tiga', 'satu', 'dua'])
    expect(pindahAntre(asli, 2, 1).map((t) => t.teks)).toEqual(['satu', 'tiga', 'dua'])
    expect(asli.map((t) => t.teks)).toEqual(['satu', 'dua', 'tiga'])
  })

  it('jatuh di tempat sendiri atau di luar batas tidak mengubah apa pun', () => {
    const asli = antre('satu', 'dua')
    expect(pindahAntre(asli, 1, 1).map((t) => t.teks)).toEqual(['satu', 'dua'])
    // Jatuh tepat sesudah dirinya sendiri juga tidak mengubah urutan.
    expect(pindahAntre(asli, 1, 2).map((t) => t.teks)).toEqual(['satu', 'dua'])
    expect(pindahAntre(asli, 9, 0).map((t) => t.teks)).toEqual(['satu', 'dua'])
    expect(pindahAntre(asli, -1, 0).map((t) => t.teks)).toEqual(['satu', 'dua'])
    expect(pindahAntre(asli, 0, -5).map((t) => t.teks)).toEqual(['satu', 'dua'])
  })

  it('indeks jatuh dihitung dari titik tengah item yang sudah dilewati', () => {
    const tengah = [10, 30, 50]
    expect(indeksJatuh(0, tengah)).toBe(0)
    expect(indeksJatuh(10, tengah)).toBe(0)
    expect(indeksJatuh(11, tengah)).toBe(1)
    expect(indeksJatuh(45, tengah)).toBe(2)
    expect(indeksJatuh(999, tengah)).toBe(3)
    expect(indeksJatuh(0, [])).toBe(0)
  })

  it('Alt+↑/↓ memindah satu langkah dan memberi indeks baru untuk fokus', () => {
    const asli = antre('satu', 'dua', 'tiga')
    const naik = geserAntre(asli, 1, -1)
    expect(naik.daftar.map((t) => t.teks)).toEqual(['dua', 'satu', 'tiga'])
    expect(naik.indeks).toBe(0)
    const turun = geserAntre(asli, 1, 1)
    expect(turun.daftar.map((t) => t.teks)).toEqual(['satu', 'tiga', 'dua'])
    expect(turun.indeks).toBe(2)
    // Di ujung atas/bawah tidak pindah, tapi fokus tetap di item yang sama.
    expect(geserAntre(asli, 0, -1).daftar.map((t) => t.teks)).toEqual(['satu', 'dua', 'tiga'])
    expect(geserAntre(asli, 0, -1).indeks).toBe(0)
    expect(geserAntre(asli, 2, 1).indeks).toBe(2)
  })
})

describe('mode tindak lanjut bawaan (A16)', () => {
  it('kunci penyimpanan per chat, pola sama dengan draf', () => {
    expect(kunciTindakLanjut(7)).toBe('fungu:tindaklanjut:7')
  })

  it('nilai tersimpan yang aneh kembali ke antre', () => {
    expect(TINDAK_LANJUT_BAWAAN).toBe('antre')
    expect(bacaTindakLanjut('sisip')).toBe('sisip')
    expect(bacaTindakLanjut('antre')).toBe('antre')
    expect(bacaTindakLanjut(null)).toBe('antre')
    expect(bacaTindakLanjut('ngawur')).toBe('antre')
  })

  it('sisip hanya berlaku untuk provider yang bisa menyisipkan', () => {
    expect(modeTindakLanjut('sisip', true)).toBe('sisip')
    expect(modeTindakLanjut('sisip', false)).toBe('antre')
    expect(modeTindakLanjut('antre', true)).toBe('antre')
  })

  it('Enter mengikuti mode, Ctrl+Enter melakukan kebalikannya', () => {
    const enter = { shift: false, ctrl: false }
    const ctrl = { shift: false, ctrl: true }
    // Mode antre (bawaan): sama seperti sebelum A16.
    expect(aksiEnter(enter, true, true, 'antre')).toBe('antre')
    expect(aksiEnter(ctrl, true, true, 'antre')).toBe('sisip')
    // Mode sisip: Enter menyisip, Ctrl+Enter mengantre.
    expect(aksiEnter(enter, true, true, 'sisip')).toBe('sisip')
    expect(aksiEnter(ctrl, true, true, 'sisip')).toBe('antre')
    // Tanpa provider sisip, keduanya mengantre walau mode tersimpan sisip.
    expect(aksiEnter(enter, true, false, 'sisip')).toBe('antre')
    expect(aksiEnter(ctrl, true, false, 'sisip')).toBe('antre')
    // Agent diam: Enter tetap kirim, apa pun modenya.
    expect(aksiEnter(enter, false, true, 'sisip')).toBe('kirim')
    expect(aksiEnter({ shift: true, ctrl: false }, true, true, 'sisip')).toBe('baris')
  })
})

describe('banner pesan gagal (A18)', () => {
  it('alasan galat membuang bungkus IPC dan awalan Error', () => {
    expect(
      alasanGalat(
        new Error("Error invoking remote method 'sesi:kirim': Error: Folder kerja belum diatur")
      )
    ).toBe('Folder kerja belum diatur')
    expect(alasanGalat(new Error('Koneksi terputus'))).toBe('Koneksi terputus')
    expect(alasanGalat('bukan Error')).toBe('bukan Error')
  })

  it('cuplikan satu baris dipotong rapi', () => {
    expect(cuplikGagal('  halo\n  dunia  ')).toBe('halo dunia')
    expect(cuplikGagal('')).toBe('')
    const panjang = cuplikGagal('a'.repeat(120), 20)
    expect(panjang).toHaveLength(20)
    expect(panjang.endsWith('…')).toBe(true)
  })

  it('judul dialog hapus antrean memakai jumlah pesan', () => {
    expect(judulHapusAntre(3)).toBe('Hapus 3 pesan antrean?')
    expect(judulHapusAntre(1)).toBe('Hapus 1 pesan antrean?')
  })
})

describe('kartu saran chat kosong (A08)', () => {
  it('dengan folder kerja menawarkan saran yang membaca proyek', () => {
    const saran = saranPrompt(true)
    expect(saran).toHaveLength(4)
    expect(saran[0]?.judul).toBe('Jelaskan isi proyek ini')
    expect(saran.some((s) => s.teks.includes('folder kerja'))).toBe(true)
    for (const s of saran) {
      expect(s.judul.trim()).not.toBe('')
      expect(s.ket.trim()).not.toBe('')
      expect(s.teks.trim()).not.toBe('')
    }
  })

  it('tanpa folder kerja tidak menawarkan hal yang butuh berkas proyek', () => {
    const saran = saranPrompt(false)
    expect(saran).toHaveLength(4)
    expect(saran[0]?.judul).toBe('Bantu susun rencana')
    for (const s of saran) {
      expect(s.teks.toLowerCase()).not.toContain('folder kerja')
      expect(s.teks.toLowerCase()).not.toContain('proyek ini')
    }
    // Dua daftar berbeda: saran folder tidak dipakai ulang tanpa folder.
    expect(saran.map((s) => s.judul)).not.toEqual(saranPrompt(true).map((s) => s.judul))
  })
})
