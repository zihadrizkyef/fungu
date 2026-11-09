/** Uji penyaring & sorotan daftar pilihan chip komposer (T-131, A42). */
import { describe, expect, it } from 'vitest'
import {
  geserPilih,
  indeksPilih,
  saringOpsi,
  teksJumlah,
  type OpsiCari
} from '../../src/renderer/chat/pilih-cari'

const model: OpsiCari[] = [
  { nilai: 'opus', label: 'Opus 5.5', ket: 'paling kuat, paling lambat' },
  { nilai: 'sonnet', label: 'Sonnet 5.5', ket: 'seimbang untuk kerja harian' },
  { nilai: 'haiku', label: 'Haiku 5.5', ket: 'paling cepat, tugas ringan' },
  { nilai: 'claude-opus-4-1', label: 'Opus 4.1', ket: 'generasi sebelumnya' }
]

describe('saringOpsi', () => {
  it('kueri kosong / spasi = semua pilihan, urutan tetap', () => {
    expect(saringOpsi(model, '')).toEqual(model)
    expect(saringOpsi(model, '   ')).toEqual(model)
  })

  it('menyaring dari nama, tidak peka huruf besar', () => {
    expect(saringOpsi(model, 'opus').map((o) => o.nilai)).toEqual(['opus', 'claude-opus-4-1'])
    expect(saringOpsi(model, 'HAIKU').map((o) => o.nilai)).toEqual(['haiku'])
  })

  it('ikut mencocokkan keterangan dan nilai', () => {
    expect(saringOpsi(model, 'cepat').map((o) => o.nilai)).toEqual(['haiku'])
    expect(saringOpsi(model, '4-1').map((o) => o.nilai)).toEqual(['claude-opus-4-1'])
  })

  it('beberapa kata harus cocok semua', () => {
    expect(saringOpsi(model, 'opus generasi').map((o) => o.nilai)).toEqual(['claude-opus-4-1'])
    expect(saringOpsi(model, 'opus zzz')).toEqual([])
  })
})

describe('geserPilih', () => {
  it('berputar di ujung daftar', () => {
    expect(geserPilih(0, -1, 3)).toBe(2)
    expect(geserPilih(2, 1, 3)).toBe(0)
  })

  it('daftar kosong = tidak ada sorotan', () => {
    expect(geserPilih(0, 1, 0)).toBe(-1)
  })

  it('belum ada sorotan: ↓ dari atas, ↑ dari bawah', () => {
    expect(geserPilih(-1, 1, 3)).toBe(0)
    expect(geserPilih(-1, -1, 3)).toBe(2)
  })
})

describe('indeksPilih & teksJumlah', () => {
  it('menemukan nilai aktif, -1 bila tidak ada', () => {
    expect(indeksPilih(model, 'sonnet')).toBe(1)
    expect(indeksPilih(model, 'tidak-ada')).toBe(-1)
  })

  it('teks jumlah di kepala daftar', () => {
    expect(teksJumlah(6, 'model')).toBe('6 model')
  })
})
