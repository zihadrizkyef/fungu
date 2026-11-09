/** Uji komposer panel chat: pilihan sumber AI dan kapan pesan boleh dikirim. */
import { describe, expect, it } from 'vitest'
import type { ProviderTampil } from '../../src/shared/tipe'
import {
  aksiEnter,
  bisaSisip,
  buangAntre,
  saatnyaKirimAntre,
  tambahAntre,
  ubahAntre,
  bolehKirim,
  effortBawaan,
  labelAntre,
  labelEffort,
  labelModel,
  modelBawaan,
  namaFolder,
  pilihanEffort,
  pilihanModel,
  providerTersambung,
  rapikanEffort,
  rapikanModel,
  sumberAwal,
  sumberUntukProvider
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
/** Provider custom lewat Claude CLI: model dari daftar, effort yang didukung model. */
const lewatCli = provider({
  id: 4,
  nama: 'Databyte CLI',
  jenis: 'cli_claude_custom',
  base_url: 'https://g.test/anthropic',
  model: [
    {
      id: 5,
      provider_id: 4,
      nama: 'MiniMax-M3',
      konteks: 200_000,
      keluaran: null,
      // 'turbo' bukan level yang dikenal `claude --effort`, jadi tidak boleh ditawarkan.
      effort: ['low', 'high', 'turbo'],
      lain: null,
      urutan: 0
    }
  ]
})

describe('komposer', () => {
  it('hanya menawarkan provider yang tersambung', () => {
    expect(providerTersambung([gw, claude, putus]).map((p) => p.nama)).toEqual([
      'Databyte',
      'Claude'
    ])
  })

  it('model bawaan selalu nama tegas: model_default, alias Claude, lalu model pertama gateway', () => {
    expect(modelBawaan(gw)).toBe('glm-4.6')
    expect(modelBawaan(provider({ id: 9, nama: 'X', model_default: 'terpilih' }))).toBe('terpilih')
    expect(modelBawaan(claude)).toBe('sonnet')
    expect(modelBawaan(lewatCli)).toBe('MiniMax-M3')
  })

  it('provider custom lewat Claude CLI memakai model dan effort miliknya', () => {
    // Batas konteks model ikut jadi keterangan dropdown, supaya bisa dicari (A42).
    expect(pilihanModel(lewatCli, null)).toEqual([
      { nilai: 'MiniMax-M3', label: 'MiniMax-M3', ket: '200.000 token konteks' }
    ])
    // Level yang tidak dikenal `--effort` disaring; CLI akan menolak seluruh perintah karenanya.
    expect(pilihanEffort(lewatCli, 'MiniMax-M3')).toEqual(['low', 'high'])
    expect(rapikanModel(lewatCli, 'model-lain')).toBe('MiniMax-M3')
    expect(sumberUntukProvider(lewatCli)).toEqual({
      provider_id: 4,
      model: 'MiniMax-M3',
      effort: 'high'
    })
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
        effort: 'high',
        worktree: null,
        ringkasan: null,
        biaya_usd: 0,
        aktif_terakhir: null
      })
    ).toEqual({ provider_id: 2, model: 'sonnet', effort: 'high' })
  })

  it('sumber awal memakai model tercatat dan effort bawaan bila sesi belum memilih', () => {
    expect(
      sumberAwal([claude], {
        node_id: 5,
        provider_id: 2,
        model: 'claude-sonnet-5-5',
        status: 'nunggu',
        mode_izin: 'tanya_dulu',
        engine_session_id: null,
        effort: null,
        worktree: null,
        ringkasan: null,
        biaya_usd: 0,
        aktif_terakhir: null
      })
    ).toEqual({ provider_id: 2, model: 'claude-sonnet-5-5', effort: 'high' })
  })

  it('chat baru memakai pilihan terakhir grup induk, tapi chat bersesi tetap ikut sesinya', () => {
    const induk = { provider_id: 2, model: 'opus', effort: 'max' }
    expect(sumberAwal([gw, claude], null, induk)).toEqual({
      provider_id: 2,
      model: 'opus',
      effort: 'max'
    })
    // Provider induk sudah putus: kembali ke provider tersambung pertama.
    expect(
      sumberAwal([putus, gw], null, { provider_id: putus.id, model: 'x', effort: null })
    ).toEqual({
      provider_id: 1,
      model: 'glm-4.6',
      effort: null
    })
  })

  it('sumber awal jatuh ke provider tersambung pertama, termasuk modelnya', () => {
    expect(sumberAwal([putus, gw], null)).toEqual({
      provider_id: 1,
      model: 'glm-4.6',
      effort: null
    })
    expect(sumberAwal([], null)).toEqual({ provider_id: null, model: null, effort: null })
  })

  it('ganti provider langsung membawa model dan effort bawaannya', () => {
    expect(sumberUntukProvider(claude)).toEqual({
      provider_id: 2,
      model: 'sonnet',
      effort: 'high'
    })
    expect(sumberUntukProvider(gw)).toEqual({ provider_id: 1, model: 'glm-4.6', effort: null })
    expect(sumberUntukProvider(undefined)).toEqual({
      provider_id: null,
      model: null,
      effort: null
    })
  })

  it('pilihan model yang tidak ada di provider diganti model bawaan', () => {
    expect(rapikanModel(gw, 'kimi-k2')).toBe('kimi-k2')
    expect(rapikanModel(gw, 'hilang')).toBe('glm-4.6')
    expect(rapikanModel(claude, null)).toBe('sonnet')
    expect(rapikanModel(claude, 'opus')).toBe('opus')
    // Nama penuh yang sudah tercatat dipakai apa adanya.
    expect(rapikanModel(claude, 'claude-sonnet-5-5')).toBe('claude-sonnet-5-5')
  })

  it('pilihan model Claude: alias saja, model tercatat ikut tampil', () => {
    expect(pilihanModel(claude, null).map((m) => m.nilai)).toEqual([
      'fable',
      'opus',
      'sonnet',
      'haiku'
    ])
    // Daftar dari CLI menggantikan alias cadangan, lengkap dengan versinya.
    const katalog = [
      { nilai: 'opus', label: 'Opus 5.5', deskripsi: '', effort: ['low', 'high'] },
      {
        nilai: 'claude-opus-4-8',
        label: 'Opus 4.8',
        deskripsi: '',
        effort: ['low', 'high', 'max']
      },
      { nilai: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5', deskripsi: '', effort: [] }
    ]
    expect(pilihanModel(claude, null, katalog).map((m) => m.label)).toEqual([
      'Sonnet', // model bawaan yang tidak ada di daftar tetap tampil di paling atas
      'Opus 5.5',
      'Opus 4.8',
      'Haiku 4.5'
    ])
    expect(pilihanEffort(claude, 'claude-opus-4-8', katalog)).toEqual(['low', 'high', 'max'])
    expect(pilihanEffort(claude, 'claude-haiku-4-5-20251001', katalog)).toEqual([])
    expect(pilihanEffort(claude, 'claude-tak-dikenal', katalog)).toHaveLength(5)
    expect(rapikanEffort(claude, 'opus', 'max', katalog)).toBeNull()
    expect(pilihanModel(claude, 'claude-x-1').map((m) => m.nilai)).toContain('claude-x-1')
    expect(pilihanModel(gw, null).map((m) => m.nilai)).toEqual(['glm-4.6', 'kimi-k2'])
  })

  it('label model enak dibaca, versi ikut tampil tanpa nomor tanggal', () => {
    expect(labelModel('opus')).toBe('Opus')
    expect(labelModel('claude-sonnet-5-5')).toBe('Sonnet 5.5')
    expect(labelModel('claude-opus-4-5-20251101')).toBe('Opus 4.5')
    expect(labelModel('glm-4.6')).toBe('glm-4.6')
    expect(labelEffort('high')).toBe('High')
  })

  it('effort bawaan tegas: high kalau ada, selain itu level pertama', () => {
    expect(effortBawaan(claude, 'opus')).toBe('high')
    expect(effortBawaan(claude, 'haiku')).toBe('high')
    expect(effortBawaan(gw, 'glm-4.6')).toBeNull()
    const bernalar = provider({
      id: 8,
      nama: 'GW3',
      model: [
        {
          id: 10,
          provider_id: 8,
          nama: 'm2',
          konteks: null,
          keluaran: null,
          effort: ['low', 'max'],
          lain: null,
          urutan: 0
        }
      ]
    })
    expect(effortBawaan(bernalar, 'm2')).toBe('low')
  })

  it('pilihan effort: Claude punya 5 level (Haiku juga), gateway ikut model', () => {
    expect(pilihanEffort(claude, 'opus')).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
    expect(pilihanEffort(claude, null)).toHaveLength(5)
    expect(pilihanEffort(claude, 'haiku')).toHaveLength(5)
    expect(pilihanEffort(gw, 'glm-4.6')).toEqual([])
    const bernalar = provider({
      id: 7,
      nama: 'GW2',
      model: [
        {
          id: 9,
          provider_id: 7,
          nama: 'm1',
          konteks: null,
          keluaran: null,
          effort: ['low', 'high'],
          lain: null,
          urutan: 0
        }
      ]
    })
    expect(pilihanEffort(bernalar, 'm1')).toEqual(['low', 'high'])
    expect(rapikanEffort(bernalar, 'm1', 'high')).toBe('high')
    expect(rapikanEffort(bernalar, 'm1', 'max')).toBeNull()
    expect(rapikanEffort(claude, 'haiku', 'high')).toBe('high')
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

describe('antrean komposer (T-086)', () => {
  it('Enter: kirim saat diam, antre saat jalan; Ctrl+Enter sisip hanya bila bisa', () => {
    const t = { shift: false, ctrl: false }
    expect(aksiEnter(t, false, true)).toBe('kirim')
    expect(aksiEnter(t, true, true)).toBe('antre')
    expect(aksiEnter({ shift: false, ctrl: true }, true, true)).toBe('sisip')
    expect(aksiEnter({ shift: false, ctrl: true }, true, false)).toBe('antre')
    expect(aksiEnter({ shift: false, ctrl: true }, false, true)).toBe('kirim')
    expect(aksiEnter({ shift: true, ctrl: false }, true, true)).toBe('baris')
  })

  it('hanya provider Claude yang bisa menyisipkan', () => {
    expect(bisaSisip({ jenis: 'cli_claude' })).toBe(true)
    expect(bisaSisip({ jenis: 'cli_claude_custom' })).toBe(true)
    expect(bisaSisip({ jenis: 'cli_opencode' })).toBe(false)
    expect(bisaSisip({ jenis: 'cli_commandcode' })).toBe(false)
    expect(bisaSisip(undefined)).toBe(false)
  })

  it('tambah, ubah, buang antrean tanpa mengubah aslinya', () => {
    const a = [{ teks: 'satu', lampiran: [] }]
    const b = tambahAntre(a, '  dua  ')
    expect(b).toEqual([
      { teks: 'satu', lampiran: [] },
      { teks: 'dua', lampiran: [] }
    ])
    expect(a).toEqual([{ teks: 'satu', lampiran: [] }])
    expect(tambahAntre(b, '   ')).toEqual(b)
    expect(ubahAntre(b, 1, ' tiga ')).toEqual([
      { teks: 'satu', lampiran: [] },
      { teks: 'tiga', lampiran: [] }
    ])
    expect(ubahAntre(b, 1, '  ')).toEqual(b)
    expect(buangAntre(b, 0)).toEqual([{ teks: 'dua', lampiran: [] }])
  })

  it('antrean menyimpan lampiran pesan itu dan pesan berlampiran saja tetap masuk', () => {
    const lampiran = [{ nama: 'a.png', mime: 'image/png', data: 'AAA' }]
    const a = tambahAntre([], '   ', lampiran)
    expect(a).toEqual([{ teks: '', lampiran }])
    expect(tambahAntre(a, '', [])).toEqual(a)
    expect(ubahAntre(a, 0, 'cek')).toEqual([{ teks: 'cek', lampiran }])
    expect(labelAntre(a[0]!)).toBe('1 lampiran')
    expect(labelAntre({ teks: 'halo', lampiran })).toBe('halo')
  })

  it('antrean terkirim hanya saat diam, tidak ditahan, dan ada isi', () => {
    const dasar = { jalan: false, mengirim: false, ditahan: false, jumlah: 1 }
    expect(saatnyaKirimAntre(dasar)).toBe(true)
    expect(saatnyaKirimAntre({ ...dasar, jalan: true })).toBe(false)
    expect(saatnyaKirimAntre({ ...dasar, mengirim: true })).toBe(false)
    expect(saatnyaKirimAntre({ ...dasar, ditahan: true })).toBe(false)
    expect(saatnyaKirimAntre({ ...dasar, jumlah: 0 })).toBe(false)
  })
})
