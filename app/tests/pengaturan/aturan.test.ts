/** Uji logika murni layar "Sumber AI": angka token, validasi model, label. */
import { describe, expect, it } from 'vitest'
import {
  alasanModel,
  labelModel,
  susunModel,
  tampilLevelEffort,
  tampilToken,
  uraiLevelEffort,
  uraiToken
} from '../../src/renderer/pengaturan/aturan'

describe('uraiToken', () => {
  it('membaca satuan k dan m', () => {
    expect(uraiToken('200k')).toBe(200_000)
    expect(uraiToken('1.5m')).toBe(1_500_000)
    expect(uraiToken('200K')).toBe(200_000)
  })

  it('membaca angka biasa dan pemisah ribuan', () => {
    expect(uraiToken('200000')).toBe(200_000)
    expect(uraiToken('128.000')).toBe(128_000)
    expect(uraiToken('64_000')).toBe(64_000)
  })

  it('kosong berarti tidak diisi', () => {
    expect(uraiToken('   ')).toBeNull()
  })

  it('teks aneh jadi NaN supaya ditolak saat disimpan', () => {
    expect(uraiToken('banyak')).toBeNaN()
    expect(uraiToken('12x')).toBeNaN()
  })
})

describe('tampilToken', () => {
  it('memendekkan ribuan dan jutaan', () => {
    expect(tampilToken(200_000)).toBe('200k')
    expect(tampilToken(1_500_000)).toBe('1,5m')
    expect(tampilToken(800)).toBe('800')
    expect(tampilToken(null)).toBe('')
  })

  it('bolak-balik dengan uraiToken tetap sama', () => {
    for (const n of [16_000, 128_000, 200_000, 1_000_000]) {
      expect(uraiToken(tampilToken(n))).toBe(n)
    }
  })
})

describe('alasanModel', () => {
  it('nama wajib, angka harus wajar', () => {
    expect(alasanModel({ nama: '  ', konteks: null, keluaran: null })).toMatch(/kosong/)
    expect(alasanModel({ nama: 'a', konteks: 0, keluaran: null })).toMatch(/Konteks/)
    expect(alasanModel({ nama: 'a', konteks: null, keluaran: 20_000_000 })).toMatch(/terlalu besar/)
    expect(alasanModel({ nama: 'a', konteks: 200_000, keluaran: null })).toBeNull()
  })
})

describe('susunModel', () => {
  const baris = (nama: string, konteks = '200k', keluaran = '64k', effort = 'low, med, high') => ({
    nama,
    konteks,
    keluaran,
    effort
  })

  it('menyusun data kirim dari isian teks', () => {
    const hasil = susunModel([baris('gpt-4.1-mini', '128k', '16k')])
    expect(hasil).toEqual({
      model: [
        { nama: 'gpt-4.1-mini', konteks: 128_000, keluaran: 16_000, effort: ['low', 'med', 'high'] }
      ]
    })
  })

  it('menolak nama ganda dan isian rusak dengan menyebut nomor baris', () => {
    expect(susunModel([baris('a'), baris('a')])).toEqual({ galat: 'Model “a” ditulis dua kali.' })
    expect(susunModel([baris('b', 'banyak')])).toMatchObject({
      galat: expect.stringContaining('ke-1')
    })
  })

  it('daftar kosong diizinkan (provider belum punya model)', () => {
    expect(susunModel([])).toEqual({ model: [] })
  })
})

describe('level effort', () => {
  const baris = (nama: string, konteks: string, keluaran: string, effort: string) => ({
    nama,
    konteks,
    keluaran,
    effort
  })

  it('memecah teks jadi daftar level, tanpa ganda', () => {
    expect(uraiLevelEffort('low, med, high')).toEqual(['low', 'med', 'high'])
    expect(uraiLevelEffort('on/off')).toEqual(['on/off'])
    expect(uraiLevelEffort('Off, off, ON')).toEqual(['off', 'on'])
    expect(uraiLevelEffort('low; med')).toEqual(['low', 'med'])
    expect(uraiLevelEffort('  ')).toEqual([])
  })

  it('menampilkannya kembali untuk kolom isian', () => {
    expect(tampilLevelEffort(['low', 'med', 'high'])).toBe('low, med, high')
    expect(tampilLevelEffort([])).toBe('')
  })

  it('menyimpan level apa adanya, dan menolak daftar kepanjangan', () => {
    const hasil = susunModel([baris('m', '128k', '16k', 'low, med, high, xhigh, max')])
    expect(hasil).toEqual({
      model: [
        {
          nama: 'm',
          konteks: 128_000,
          keluaran: 16_000,
          effort: ['low', 'med', 'high', 'xhigh', 'max']
        }
      ]
    })
    const banyak = Array.from({ length: 9 }, (_, i) => `l${i}`).join(',')
    expect(susunModel([baris('m', '128k', '16k', banyak)])).toMatchObject({
      galat: expect.stringContaining('maksimal 8')
    })
  })
})

describe('labelModel', () => {
  it('menyebut jumlah atau belum ada', () => {
    expect(labelModel(0)).toBe('belum ada model')
    expect(labelModel(3)).toBe('3 model')
  })
})
