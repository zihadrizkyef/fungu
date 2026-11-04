/** Uji komposer panel chat: pilihan sumber AI dan kapan pesan boleh dikirim. */
import { describe, expect, it } from 'vitest'
import type { ProviderTampil } from '../../src/shared/tipe'
import {
  bolehKirim,
  modelBawaan,
  namaFolder,
  providerTersambung,
  rapikanModel,
  sumberAwal
} from '../../src/renderer/chat/komposer'

const provider = (
  ubah: Partial<ProviderTampil> & { id: number; nama: string }
): ProviderTampil => ({
  jenis: 'openai_compat',
  base_url: 'https://gateway.test/v1',
  model_default: null,
  ref_kunci: null,
  aktif: 1,
  ada_kunci: true,
  model: [],
  ...ubah
})

const gw = provider({
  id: 1,
  nama: 'Databyte',
  model: [
    {
      id: 1,
      provider_id: 1,
      nama: 'glm-4.6',
      konteks: null,
      keluaran: null,
      effort: [],
      lain: null,
      urutan: 0
    },
    {
      id: 2,
      provider_id: 1,
      nama: 'kimi-k2',
      konteks: null,
      keluaran: null,
      effort: [],
      lain: null,
      urutan: 1
    }
  ]
})
const claude = provider({ id: 2, nama: 'Claude', jenis: 'cli_claude', base_url: null })
const putus = provider({ id: 3, nama: 'Lama', aktif: 0 })

describe('komposer', () => {
  it('hanya menawarkan provider yang tersambung', () => {
    expect(providerTersambung([gw, claude, putus]).map((p) => p.nama)).toEqual([
      'Databyte',
      'Claude'
    ])
  })

  it('model bawaan: model_default, lalu model pertama gateway', () => {
    expect(modelBawaan(gw)).toBe('glm-4.6')
    expect(modelBawaan(provider({ id: 9, nama: 'X', model_default: 'terpilih' }))).toBe('terpilih')
    expect(modelBawaan(claude)).toBeNull()
  })

  it('sumber awal ikut sesi bila provider-nya masih tersambung', () => {
    expect(
      sumberAwal([gw, claude], {
        node_id: 5,
        provider_id: 2,
        model: null,
        status: 'nunggu',
        mode_izin: 'tanya_dulu',
        engine_session_id: null,
        worktree: null,
        ringkasan: null,
        biaya_usd: 0,
        aktif_terakhir: null
      })
    ).toEqual({ provider_id: 2, model: null })
  })

  it('sumber awal jatuh ke provider tersambung pertama, termasuk modelnya', () => {
    expect(sumberAwal([putus, gw], null)).toEqual({ provider_id: 1, model: 'glm-4.6' })
    expect(sumberAwal([], null)).toEqual({ provider_id: null, model: null })
  })

  it('pilihan model yang tidak ada di provider diganti model bawaan', () => {
    expect(rapikanModel(gw, 'kimi-k2')).toBe('kimi-k2')
    expect(rapikanModel(gw, 'hilang')).toBe('glm-4.6')
    expect(rapikanModel(claude, 'apa pun')).toBeNull()
  })

  it('nama folder pendek untuk chip, tahan garis miring dua arah', () => {
    expect(namaFolder('D:\\kerja\\proyek\\')).toBe('proyek')
    expect(namaFolder('/home/zihad/kerja/app')).toBe('app')
    expect(namaFolder('D:/')).toBe('D:')
  })

  it('pesan boleh dikirim hanya saat ada isi dan agent tidak jalan', () => {
    expect(bolehKirim('halo', false)).toBe(true)
    expect(bolehKirim('   ', false)).toBe(false)
    expect(bolehKirim('halo', true)).toBe(false)
  })
})
