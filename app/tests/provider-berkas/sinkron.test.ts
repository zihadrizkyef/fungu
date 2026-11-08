/** Uji `providers.json` (T-109): ekspor tanpa kunci, baca + validasi, dan sinkron ke operasi provider. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ProviderBaru, ProviderTampil, ProviderUbah } from '../../src/shared/tipe'
import { mulaiPantauBerkasProvider } from '../../src/main/provider-berkas/pantau'
import {
  bacaBerkas,
  eksporBerkas,
  terapkanBerkas,
  type OperasiProvider
} from '../../src/main/provider-berkas/sinkron'

function provider(sebagian: Partial<ProviderTampil> & { nama: string }): ProviderTampil {
  return {
    id: 1,
    jenis: 'openai_compat',
    base_url: 'https://gateway.example/v1',
    model_default: 'm1',
    ref_kunci: 'fungu/provider/1',
    aktif: 1,
    ada_kunci: true,
    model: [
      {
        id: 1,
        provider_id: 1,
        nama: 'm1',
        konteks: 1000,
        keluaran: 500,
        effort: ['low'],
        lain: null,
        urutan: 0
      }
    ],
    ...sebagian
  }
}

/** Operasi tiruan: mencatat panggilan, menyimpan keadaan di memori. */
function tiruan(awal: ProviderTampil[]): OperasiProvider & {
  panggilan: string[]
  daftarSekarang: ProviderTampil[]
} {
  const t = {
    panggilan: [] as string[],
    daftarSekarang: [...awal],
    daftar: () => t.daftarSekarang,
    buat: (data: ProviderBaru) => {
      t.panggilan.push(`buat:${JSON.stringify(data)}`)
      t.daftarSekarang.push(
        provider({ id: 99, nama: data.nama, jenis: data.jenis, ada_kunci: false })
      )
    },
    ubah: (id: number, ubah: ProviderUbah) => {
      t.panggilan.push(`ubah:${id}:${JSON.stringify(ubah)}`)
    },
    hapus: (id: number) => {
      t.panggilan.push(`hapus:${id}`)
    }
  }
  return t
}

describe('eksporBerkas', () => {
  it('memuat provider dan model, hanya tanda ada_kunci, tanpa ref_kunci atau kunci', () => {
    const teks = eksporBerkas([provider({ nama: 'Databyte' })])
    const isi = JSON.parse(teks)
    expect(isi.provider[0]).toMatchObject({ nama: 'Databyte', ada_kunci: true })
    expect(isi.provider[0].model[0]).toEqual({
      nama: 'm1',
      konteks: 1000,
      keluaran: 500,
      effort: ['low']
    })
    expect(teks).not.toContain('ref_kunci')
    expect(teks).not.toContain('fungu/provider/1')
  })

  it('hasil ekspor bisa dibaca lalu diterapkan tanpa mengubah apa pun', () => {
    const awal = [provider({ nama: 'Databyte' })]
    const ops = tiruan(awal)
    const hasil = terapkanBerkas(bacaBerkas(eksporBerkas(awal)), ops)
    expect(hasil).toEqual({ dibuat: [], diubah: [], dihapus: [], galat: [] })
    expect(ops.panggilan).toEqual([])
  })
})

describe('bacaBerkas', () => {
  it('menolak yang bukan JSON atau bentuknya salah, dengan pesan jelas', () => {
    expect(() => bacaBerkas('{ rusak')).toThrow(/Bukan JSON/)
    expect(() => bacaBerkas('[]')).toThrow(/objek/)
    expect(() => bacaBerkas('{"versi": 1}')).toThrow(/"provider"/)
    expect(() => bacaBerkas('{"versi": 7, "provider": []}')).toThrow(/versi/)
  })
})

describe('terapkanBerkas', () => {
  it('membuat provider baru tanpa kunci', () => {
    const ops = tiruan([])
    const hasil = terapkanBerkas(
      bacaBerkas(
        JSON.stringify({
          provider: [
            {
              nama: 'Baru',
              jenis: 'openai_compat',
              base_url: 'https://x.example/v1/',
              model: [{ nama: 'a', konteks: 2000 }]
            }
          ]
        })
      ),
      ops
    )
    expect(hasil.dibuat).toEqual(['Baru'])
    const data = JSON.parse(ops.panggilan[0].replace('buat:', ''))
    expect(data.base_url).toBe('https://x.example/v1')
    expect(data.kunci ?? null).toBeNull()
    expect(data.model[0]).toMatchObject({ nama: 'a', konteks: 2000 })
  })

  it('mengubah hanya kolom yang berbeda', () => {
    const ops = tiruan([provider({ nama: 'Databyte' })])
    const hasil = terapkanBerkas(
      bacaBerkas(
        JSON.stringify({ provider: [{ nama: 'Databyte', model_default: 'm2', aktif: 0 }] })
      ),
      ops
    )
    expect(hasil.diubah).toEqual(['Databyte'])
    expect(JSON.parse(ops.panggilan[0].replace('ubah:1:', ''))).toEqual({
      model_default: 'm2',
      aktif: 0
    })
  })

  it('mengganti daftar model kalau berbeda', () => {
    const ops = tiruan([provider({ nama: 'Databyte' })])
    terapkanBerkas(
      bacaBerkas(
        JSON.stringify({
          provider: [{ nama: 'Databyte', model: [{ nama: 'm1' }, { nama: 'm2', effort: ['On'] }] }]
        })
      ),
      ops
    )
    const ubah = JSON.parse(ops.panggilan[0].replace('ubah:1:', ''))
    expect(ubah.model.map((m: { nama: string }) => m.nama)).toEqual(['m1', 'm2'])
    expect(ubah.model[1].effort).toEqual(['on'])
  })

  it('provider yang tidak disebut tidak disentuh; hapus hanya kalau diminta', () => {
    const ops = tiruan([provider({ nama: 'A' }), provider({ id: 2, nama: 'B' })])
    const hasil = terapkanBerkas(
      bacaBerkas(JSON.stringify({ provider: [{ nama: 'B', hapus: true }] })),
      ops
    )
    expect(hasil.dihapus).toEqual(['B'])
    expect(ops.panggilan).toEqual(['hapus:2'])
  })

  it('menolak kunci API di berkas dan tidak menyimpannya', () => {
    const ops = tiruan([provider({ nama: 'Databyte' })])
    const hasil = terapkanBerkas(
      bacaBerkas(JSON.stringify({ provider: [{ nama: 'Databyte', kunci: 'sk-rahasia-123' }] })),
      ops
    )
    expect(ops.panggilan).toEqual([])
    expect(hasil.galat).toHaveLength(1)
    expect(hasil.galat[0]).toMatch(/Kunci API diisi lewat Fungu/)
    expect(hasil.galat[0]).not.toContain('sk-rahasia-123')
  })

  it('jenis tidak bisa diubah, nama ganda ditolak, entri buruk tidak menghentikan yang lain', () => {
    const ops = tiruan([provider({ nama: 'Databyte' })])
    const hasil = terapkanBerkas(
      bacaBerkas(
        JSON.stringify({
          provider: [
            { nama: 'Databyte', jenis: 'cli_claude' },
            { nama: 'Databyte', model_default: 'x' },
            { nama: 'Baru', jenis: 'ngawur' },
            { nama: 'Bagus', jenis: 'cli_claude' }
          ]
        })
      ),
      ops
    )
    expect(hasil.galat).toHaveLength(3)
    expect(hasil.dibuat).toEqual(['Bagus'])
  })

  it('base_url bukan http(s) ditolak lewat pemeriksa yang sama dengan UI', () => {
    const ops = tiruan([provider({ nama: 'Databyte' })])
    const hasil = terapkanBerkas(
      bacaBerkas(JSON.stringify({ provider: [{ nama: 'Databyte', base_url: 'ftp://x' }] })),
      ops
    )
    expect(hasil.galat[0]).toMatch(/http/)
    expect(ops.panggilan).toEqual([])
  })
})

describe('pemantau berkas', () => {
  let folder: string
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'fungu-providers-'))
  })
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('membuat berkas dari DB kalau belum ada', () => {
    const jalur = join(folder, 'providers.json')
    const p = mulaiPantauBerkasProvider(jalur, tiruan([provider({ nama: 'Databyte' })]))
    p.berhenti()
    expect(JSON.parse(readFileSync(jalur, 'utf8')).provider[0].nama).toBe('Databyte')
  })

  it('berkas yang sudah ada diterapkan saat mulai, kunci salah tulis dibuang dari berkas, galat dicatat', () => {
    const jalur = join(folder, 'providers.json')
    writeFileSync(
      jalur,
      JSON.stringify({
        provider: [{ nama: 'Databyte', kunci: 'sk-rahasia-123', model_default: 'm2' }]
      })
    )
    const ops = tiruan([provider({ nama: 'Databyte' })])
    const p = mulaiPantauBerkasProvider(jalur, ops)
    p.berhenti()
    expect(ops.panggilan).toEqual([])
    expect(readFileSync(jalur, 'utf8')).not.toContain('sk-rahasia-123')
    const galat = readFileSync(join(folder, 'providers.galat.txt'), 'utf8')
    expect(galat).toMatch(/Kunci API diisi lewat Fungu/)
    expect(galat).not.toContain('sk-rahasia-123')
  })

  it('berkas rusak tidak ditimpa dan galatnya dicatat; berkas valid menghapus catatan galat', () => {
    const jalur = join(folder, 'providers.json')
    writeFileSync(jalur, '{ setengah')
    const ops = tiruan([provider({ nama: 'Databyte' })])
    mulaiPantauBerkasProvider(jalur, ops).berhenti()
    expect(readFileSync(jalur, 'utf8')).toBe('{ setengah')
    expect(existsSync(join(folder, 'providers.galat.txt'))).toBe(true)

    writeFileSync(jalur, JSON.stringify({ provider: [] }))
    mulaiPantauBerkasProvider(jalur, ops).berhenti()
    expect(existsSync(join(folder, 'providers.galat.txt'))).toBe(false)
  })
})
