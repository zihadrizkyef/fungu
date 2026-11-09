/** Uji jendela konteks & catatan ganti model (T-131, A43–A45). */
import { describe, expect, it } from 'vitest'
import {
  AMBANG_BLOKIR,
  AMBANG_PERINGATAN,
  bolehTetapGanti,
  catatanDariSistem,
  hitungKonteks,
  jamCatatan,
  judulChipKonteks,
  konteksDariHasil,
  konteksDariRiwayat,
  perluPengaman,
  rincianKonteks,
  teksCatatanModel,
  teksChipKonteks,
  ringkasCompact,
  teksPenandaRingkas,
  tingkatKonteks,
  tokenLengkap,
  tokenPendek,
  tokenPascaCompact
} from '../../src/renderer/chat/konteks'

/** Bentuk `result` Claude sungguhan (dipangkas): haiku, jendela 1 juta. */
const hasilHaiku = JSON.stringify({
  type: 'result',
  usage: {
    input_tokens: 4,
    cache_creation_input_tokens: 23675,
    cache_read_input_tokens: 55221,
    output_tokens: 112
  },
  modelUsage: {
    'claude-haiku-5-5': {
      inputTokens: 4,
      cacheReadInputTokens: 55221,
      cacheCreationInputTokens: 23675,
      contextWindow: 1000000
    }
  }
})

/** Bentuk yang sama dengan jendela 200 rb dan isi 172 rb (86%). */
const hasilPenuh = JSON.stringify({
  type: 'result',
  usage: { input_tokens: 2000, cache_creation_input_tokens: 0, cache_read_input_tokens: 170000 },
  modelUsage: {
    'claude-sonnet-5-5': {
      inputTokens: 2000,
      cacheReadInputTokens: 170000,
      cacheCreationInputTokens: 0,
      contextWindow: 200000
    }
  }
})

describe('konteksDariHasil', () => {
  it('menjumlahkan token prompt giliran terakhir', () => {
    expect(konteksDariHasil(hasilHaiku)).toEqual({
      terpakai: 78900,
      total: 1000000,
      model: 'claude-haiku-5-5'
    })
  })

  it('membaca bentuk jendela 200 rb (Sonnet)', () => {
    expect(konteksDariHasil(hasilPenuh)).toEqual({
      terpakai: 172000,
      total: 200000,
      model: 'claude-sonnet-5-5'
    })
  })

  it('memilih model utama, bukan subagent, saat ada beberapa entri', () => {
    const isi = JSON.stringify({
      type: 'result',
      usage: { input_tokens: 10, cache_read_input_tokens: 5000 },
      modelUsage: {
        'claude-haiku-5-5': { inputTokens: 10, cacheReadInputTokens: 1000, contextWindow: 200000 },
        'claude-opus-5-5': { inputTokens: 10, cacheReadInputTokens: 5000, contextWindow: 1000000 }
      }
    })
    expect(konteksDariHasil(isi)?.model).toBe('claude-opus-5-5')
    expect(konteksDariHasil(isi)?.total).toBe(1000000)
  })

  it('menerima result tanpa modelUsage: total tidak diketahui, bukan ditebak', () => {
    const isi = JSON.stringify({ type: 'result', usage: { input_tokens: 1200 } })
    expect(konteksDariHasil(isi)).toEqual({ terpakai: 1200, total: null, model: null })
  })

  it('mengabaikan bukan-result, isi rusak, dan pemakaian kosong', () => {
    expect(konteksDariHasil('bukan json')).toBeNull()
    expect(
      konteksDariHasil(JSON.stringify({ type: 'assistant', usage: { input_tokens: 5 } }))
    ).toBeNull()
    expect(konteksDariHasil(JSON.stringify({ type: 'result', usage: {} }))).toBeNull()
  })
})

describe('hitungKonteks', () => {
  it('menghitung persen dan sisa', () => {
    const a = hitungKonteks({ terpakai: 172000, total: 200000, model: 'claude-sonnet-5-5' })
    expect(a.persen).toBe(86)
    expect(a.sisa).toBe(28000)
  })

  it('tanpa ukuran jendela: persen dan sisa tetap null', () => {
    const a = hitungKonteks({ terpakai: 1200, total: null, model: null })
    expect(a.persen).toBeNull()
    expect(a.sisa).toBeNull()
  })

  it('persen dijepit 0–100 walau token melebihi jendela', () => {
    expect(hitungKonteks({ terpakai: 300000, total: 200000, model: null }).persen).toBe(100)
    expect(hitungKonteks({ terpakai: 300000, total: 200000, model: null }).sisa).toBe(0)
  })
})

describe('ambang pengaman ganti model', () => {
  it('mulai bertanya di 80%', () => {
    expect(AMBANG_PERINGATAN).toBe(80)
    expect(perluPengaman(79)).toBe(false)
    expect(perluPengaman(80)).toBe(true)
    expect(perluPengaman(null)).toBe(false)
  })

  it('"Tetap ganti" diblokir di atas 95%', () => {
    expect(AMBANG_BLOKIR).toBe(95)
    expect(bolehTetapGanti(95)).toBe(true)
    expect(bolehTetapGanti(96)).toBe(false)
    expect(bolehTetapGanti(null)).toBe(true)
  })

  it('tingkat tampilan chip mengikuti kedua ambang', () => {
    expect(tingkatKonteks(null)).toBe('aman')
    expect(tingkatKonteks(42)).toBe('aman')
    expect(tingkatKonteks(80)).toBe('peringatan')
    expect(tingkatKonteks(95)).toBe('peringatan')
    expect(tingkatKonteks(96)).toBe('penuh')
  })
})

describe('teks chip dan rincian', () => {
  it('chip memakai persen bila diketahui, token bila tidak', () => {
    expect(teksChipKonteks(hitungKonteks({ terpakai: 172000, total: 200000, model: null }))).toBe(
      '86%'
    )
    expect(teksChipKonteks(hitungKonteks({ terpakai: 78900, total: null, model: null }))).toBe(
      '78.900 token'
    )
    expect(judulChipKonteks(hitungKonteks({ terpakai: 10, total: null, model: null }))).toContain(
      'belum diketahui'
    )
  })

  it('rincian menyebut terpakai, total, sisa, dan persen', () => {
    const baris = rincianKonteks(hitungKonteks({ terpakai: 172000, total: 200000, model: null }))
    expect(baris.map((b) => b.label)).toEqual(['Terpakai', 'Total jendela', 'Sisa', 'Persen'])
    expect(baris[0].nilai).toBe('172.000 token')
    expect(baris[2].nilai).toBe('± 28.000 token')
    expect(baris[3].nilai).toBe('86%')
  })

  it('tanpa ukuran jendela: rincian bilang belum diketahui, bukan angka karangan', () => {
    const baris = rincianKonteks(hitungKonteks({ terpakai: 1200, total: null, model: null }))
    expect(baris[1].nilai).toBe('Belum diketahui')
    expect(baris[2].nilai).toBe('Belum diketahui')
    expect(baris[3].nilai).toBe('Belum diketahui')
  })

  it('format token dan jam lokal', () => {
    expect(tokenLengkap(84210)).toBe('84.210')
    expect(jamCatatan(null)).toBeNull()
    expect(jamCatatan(new Date(2026, 10, 9, 8, 5).getTime())).toBe('08.05')
  })
})

describe('konteksDariRiwayat', () => {
  /** Giliran `/compact` selesai tanpa pemakaian (bentuk sungguhan dari CLI). */
  const hasilCompact = JSON.stringify({
    type: 'result',
    subtype: 'success',
    num_turns: 0,
    usage: {
      input_tokens: 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      output_tokens: 0
    },
    modelUsage: {
      'claude-haiku-5-5': {
        inputTokens: 24618,
        cacheReadInputTokens: 74009,
        cacheCreationInputTokens: 63139,
        contextWindow: 1000000
      }
    }
  })
  const batas = JSON.stringify({
    type: 'system',
    subtype: 'compact_boundary',
    compact_metadata: { trigger: 'manual', pre_tokens: 42992, post_tokens: 9765 }
  })

  it('memakai hasil terakhir yang benar-benar membawa angka', () => {
    expect(
      konteksDariRiwayat([
        { jenis: 'pesan_user', isi: '{}' },
        { jenis: 'hasil', isi: hasilPenuh },
        { jenis: 'hasil', isi: hasilCompact }
      ])
    ).toEqual({ terpakai: 172000, total: 200000, model: 'claude-sonnet-5-5' })
  })

  it('sesudah /compact: isi jendela memakai post_tokens, ukuran tetap dari hasil', () => {
    expect(
      konteksDariRiwayat([
        { jenis: 'hasil', isi: hasilPenuh },
        { jenis: 'sistem', isi: batas },
        { jenis: 'hasil', isi: hasilCompact }
      ])
    ).toEqual({ terpakai: 9765, total: 200000, model: 'claude-sonnet-5-5' })
  })

  it('membaca post_tokens hanya dari compact_boundary', () => {
    expect(tokenPascaCompact(batas)).toBe(9765)
    expect(tokenPascaCompact(JSON.stringify({ subtype: 'init' }))).toBeNull()
    expect(tokenPascaCompact('bukan json')).toBeNull()
  })

  it('melewati hasil subagent dan riwayat tanpa angka', () => {
    expect(
      konteksDariRiwayat([
        { jenis: 'hasil', isi: hasilHaiku, parent_tool_id: 'tool-1' },
        { jenis: 'teks', isi: '{}' }
      ])
    ).toBeNull()
  })
})

describe('catatan ganti model', () => {
  it('menyusun kalimat catatan', () => {
    expect(teksCatatanModel('Sonnet 5.5', 'Opus 5')).toBe('Model diganti dari Sonnet 5.5 ke Opus 5')
    expect(teksCatatanModel(null, 'Opus 5')).toBe('Model diganti ke Opus 5')
    expect(teksCatatanModel('  ', 'Opus 5')).toBe('Model diganti ke Opus 5')
  })

  it('membaca event sistem hanya untuk ganti model', () => {
    const isi = {
      subtype: 'ganti_model',
      dari: 'Sonnet 5.5',
      ke: 'Opus 5',
      nilai_dari: 'sonnet',
      nilai_ke: 'opus'
    }
    expect(catatanDariSistem(isi, 1000)).toEqual({
      teks: 'Model diganti dari Sonnet 5.5 ke Opus 5',
      waktu: 1000
    })
    expect(catatanDariSistem({ subtype: 'dihentikan_user' })).toBeNull()
    expect(catatanDariSistem({ subtype: 'ganti_model', ke: '' })).toBeNull()
  })
})

describe('penanda konteks diringkas (T-136, B25)', () => {
  const batas = JSON.stringify({
    subtype: 'compact_boundary',
    compact_metadata: { pre_tokens: 97432, post_tokens: 9123, trigger: 'manual' }
  })

  it('membaca pre/post tokens dari compact_boundary', () => {
    expect(ringkasCompact(batas)).toEqual({ pre: 97432, post: 9123 })
    expect(ringkasCompact(JSON.stringify({ subtype: 'compact_boundary' }))).toEqual({
      pre: null,
      post: null
    })
    expect(ringkasCompact(JSON.stringify({ subtype: 'init' }))).toBeNull()
    expect(ringkasCompact('bukan json')).toBeNull()
  })

  it('menyusun teks penanda: dengan angka bila ada, label saja bila tidak', () => {
    expect(teksPenandaRingkas(97432, 9123)).toBe('✂ Konteks diringkas · 97rb → 9rb')
    expect(teksPenandaRingkas(950, 320)).toBe('✂ Konteks diringkas · 950 → 320')
    expect(teksPenandaRingkas(null, null)).toBe('✂ Konteks diringkas')
  })

  it('token pendek: ribuan jadi rb, di bawah 1000 apa adanya', () => {
    expect(tokenPendek(97432)).toBe('97rb')
    expect(tokenPendek(9123)).toBe('9rb')
    expect(tokenPendek(999)).toBe('999')
  })
})
