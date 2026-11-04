/** Uji repo model provider: effort disimpan sebagai daftar level, urutan, dan penggantian. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as model from '../../src/main/db/model-repo'
import * as provider from '../../src/main/db/provider-repo'

let pid: number

beforeEach(() => {
  bukaDb(':memory:')
  pid = provider.buatProvider({ nama: 'Databyte', jenis: 'openai_compat' }, null).id
})

afterEach(() => tutupDb())

describe('level effort di database', () => {
  it('disimpan sebagai JSON dan dibaca kembali sebagai daftar', () => {
    model.gantiModel(pid, [
      {
        nama: 'glm-4.6',
        konteks: 200_000,
        keluaran: 128_000,
        effort: ['low', 'med', 'high', 'xhigh', 'max']
      },
      { nama: 'kimi-k2.7', effort: ['on', 'off'] },
      { nama: 'llama', effort: [] }
    ])
    const hasil = model.daftarModel(pid)
    expect(hasil.map((m) => m.nama)).toEqual(['glm-4.6', 'kimi-k2.7', 'llama'])
    expect(hasil[0]!.effort).toEqual(['low', 'med', 'high', 'xhigh', 'max'])
    expect(hasil[1]!.effort).toEqual(['on', 'off'])
    expect(hasil[2]!.effort).toEqual([])
    expect(hasil[2]!.konteks).toBeNull()
  })

  it('mengganti daftar tidak menyisakan model lama', () => {
    model.gantiModel(pid, [{ nama: 'a' }, { nama: 'b' }])
    model.gantiModel(pid, [{ nama: 'c', effort: ['low'] }])
    expect(model.daftarModel(pid).map((m) => m.nama)).toEqual(['c'])
    expect(model.daftarModel(pid)[0]!.urutan).toBe(0)
  })

  it('uraian JSON rusak dianggap tanpa level', () => {
    expect(model.uraiLevel('bukan json')).toEqual([])
    expect(model.uraiLevel('{"a":1}')).toEqual([])
    expect(model.uraiLevel(null)).toEqual([])
    expect(model.tulisLevel(undefined)).toBe('[]')
  })

  it('model ikut terhapus saat provider dihapus', () => {
    model.gantiModel(pid, [{ nama: 'a' }])
    provider.hapusProvider(pid)
    expect(model.daftarModel(pid)).toEqual([])
  })
})
