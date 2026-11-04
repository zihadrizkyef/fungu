/** Uji repo provider: kolom dasar, pemakaian oleh sesi, dan provider bawaan. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, jalankan, tutupDb } from '../../src/main/db/koneksi'
import * as node from '../../src/main/db/node-repo'
import * as repo from '../../src/main/db/provider-repo'

beforeEach(() => bukaDb(':memory:'))
afterEach(() => tutupDb())

describe('provider-repo', () => {
  it('menyimpan kolom gateway apa adanya', () => {
    const p = repo.buatProvider(
      {
        nama: 'Databyte',
        jenis: 'openai_compat',
        base_url: 'https://api.databyte.ai/v1',
        model_default: 'gpt-4.1-mini'
      },
      'fungu/provider/1'
    )
    expect(p.nama).toBe('Databyte')
    expect(p.base_url).toBe('https://api.databyte.ai/v1')
    expect(p.ref_kunci).toBe('fungu/provider/1')
    expect(repo.providerJenis('openai_compat')?.id).toBe(p.id)
  })

  it('mengubah hanya kolom yang dikirim', () => {
    const p = repo.buatProvider({ nama: 'Claude', jenis: 'cli_claude' }, null)
    const baru = repo.ubahProvider(p.id, { model_default: 'sonnet' })
    expect(baru.model_default).toBe('sonnet')
    expect(baru.nama).toBe('Claude')
  })

  it('menghitung sesi yang memakai provider', () => {
    const p = repo.buatProvider({ nama: 'Claude', jenis: 'cli_claude' }, null)
    expect(repo.jumlahSesiProvider(p.id)).toBe(0)
    const grup = node.buatNode({ jenis: 'grup', nama: 'Kerjaan' })
    const chat = node.buatNode({ jenis: 'chat', nama: 'Diskon', parent_id: grup.id })
    // Baris sesi dibuat langsung: repo sesi butuh provider yang sama.
    jalankan('INSERT INTO sesi (node_id, provider_id) VALUES (?, ?)', chat.id, p.id)
    expect(repo.jumlahSesiProvider(p.id)).toBe(1)
  })

  it('provider bawaan hanya dibuat kalau belum ada provider', () => {
    repo.pastikanProviderBawaan()
    const awal = repo.daftarProvider()
    expect(awal).toHaveLength(1)
    expect(awal[0]!.jenis).toBe('cli_claude')
    repo.pastikanProviderBawaan()
    expect(repo.daftarProvider()).toHaveLength(1)
  })

  it('menghapus provider', () => {
    const p = repo.buatProvider({ nama: 'opencode', jenis: 'cli_opencode' }, null)
    repo.hapusProvider(p.id)
    expect(repo.ambilProvider(p.id)).toBeUndefined()
  })
})
