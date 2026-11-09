/**
 * Test logika murni subagent & tugas latar (T-139, C18–C20): `subagent.ts`.
 */
import { describe, expect, it } from 'vitest'
import type { ItemChat } from '../../src/renderer/chat/pesan'
import {
  blokPesan,
  durasiTugas,
  jumlahJalanTugas,
  kumpulanBaru,
  labelDurasiTugas,
  langkahDariBlok,
  ringkasHasilTugas,
  tambahLangkah,
  teksChipTugas,
  tugasDariItems,
  type Tugas
} from '../../src/renderer/chat/subagent'
import type { Objek } from '../../src/renderer/chat/pesan'

/** Ringkasan tool sederhana untuk test. */
const ringkasTool = (nama: string, masukan: Objek): string =>
  typeof masukan.command === 'string' ? masukan.command : nama

const teksEvent = (teks: string): Objek => ({
  message: { role: 'assistant', content: [{ type: 'text', text: teks }] }
})
const mikirEvent = (teks: string): Objek => ({
  message: { role: 'assistant', content: [{ type: 'thinking', thinking: teks }] }
})
const toolUseEvent = (id: string, perintah: string): Objek => ({
  message: {
    role: 'assistant',
    content: [{ type: 'tool_use', id, name: 'Bash', input: { command: perintah } }]
  }
})
const toolResultEvent = (id: string, galat = false): Objek => ({
  message: {
    role: 'user',
    content: [{ type: 'tool_result', tool_use_id: id, is_error: galat, content: 'selesai' }]
  }
})

/** Wrapper test: event utuh → blok → langkah. */
const urai = (event: Objek): ReturnType<typeof langkahDariBlok> =>
  langkahDariBlok(blokPesan(event), ringkasTool)

describe('langkahDariBlok (C18)', () => {
  it('teks subagent jadi langkah teks', () => {
    const hasil = urai(
      {
        message: {
          role: 'assistant',
          content: [{ type: 'text', text: '  Membaca sesi.ts…  ' }]
        }
      }
    )
    expect(hasil.langkah).toEqual([
      { jenis: 'teks', teks: 'Membaca sesi.ts…', mikir: false, keadaan: 'ok' }
    ])
    expect(hasil.idTool).toEqual([])
    expect(hasil.hasil).toEqual([])
  })

  it('thinking jadi langkah mikir', () => {
    const hasil = urai(mikirEvent('perlu cek duplikasi'))
    expect(hasil.langkah[0]).toMatchObject({ jenis: 'teks', mikir: true })
  })

  it('tool_use jadi langkah jalan, tool_result menutupnya', () => {
    const mulai = urai(toolUseEvent('t1', 'grep validate src'))
    expect(mulai.idTool).toEqual(['t1'])
    expect(mulai.langkah[0]).toMatchObject({
      jenis: 'tool',
      teks: 'grep validate src',
      keadaan: 'jalan'
    })
    const tutup = urai(toolResultEvent('t1'))
    expect(tutup.hasil).toEqual([{ id: 't1', keadaan: 'ok' }])
    const gagal = urai(toolResultEvent('t1', true))
    expect(gagal.hasil).toEqual([{ id: 't1', keadaan: 'gagal' }])
  })

  it('teks kosong dan blok asing diabaikan', () => {
    const hasil = langkahDariBlok(
      [{ message: { role: 'assistant', content: [{ type: 'text', text: '  ' }] } }, {}],
      ringkasTool
    )
    expect(hasil.langkah).toEqual([])
  })
})

describe('tambahLangkah (C18)', () => {
  it('hasil tool menutup langkah yang cocok di kumpulan', () => {
    const k = kumpulanBaru()
    tambahLangkah(k, urai(teksEvent('mulai')))
    tambahLangkah(k, urai(toolUseEvent('t1', 'ls')))
    tambahLangkah(k, urai(toolResultEvent('t1')))
    expect(k.langkah).toHaveLength(2)
    expect(k.langkah[1]).toMatchObject({ jenis: 'tool', keadaan: 'ok' })
  })

  it('urutan langkah mengikuti urutan event', () => {
    const k = kumpulanBaru()
    tambahLangkah(k, urai(toolUseEvent('a', 'satu')))
    tambahLangkah(k, urai(toolUseEvent('b', 'dua')))
    tambahLangkah(k, urai(toolResultEvent('b', true)))
    expect(k.langkah.map((l) => l.teks)).toEqual(['satu', 'dua'])
    expect(k.langkah[1]?.keadaan).toBe('gagal')
    // yang belum ada hasilnya tetap jalan
    expect(k.langkah[0]?.keadaan).toBe('jalan')
  })
})

// ===== C19/C20: daftar tugas =====

/** Kartu tool palsu secukupnya untuk tugasDariItems. */
function kartuTool(
  id: number,
  alat: string,
  masukan: Objek,
  keadaan: 'jalan' | 'ok' | 'gagal',
  keluaran: string | null
): ItemChat {
  return {
    jenis: 'tool',
    id: `e${id}b0`,
    alat,
    ringkas: alat,
    masukan: JSON.stringify(masukan),
    keluaran,
    gambar: [],
    keadaan
  }
}

const WAKTU = new Map<number, number>([
  [1, 1_000_000],
  [2, 2_000_000]
])

describe('tugasDariItems (C19/C20)', () => {
  it('Task jadi subagent dengan nama dari description', () => {
    const tugas = tugasDariItems(
      [
        kartuTool(1, 'Task', { description: 'Bedah modul sesi', prompt: 'panjang' }, 'jalan', null)
      ],
      WAKTU
    )
    expect(tugas).toEqual([
      {
        id: 'e1b0',
        jenis: 'subagent',
        nama: 'Bedah modul sesi',
        status: 'jalan',
        mulai: 1_000_000,
        akhir: null,
        hasil: null
      }
    ])
  })

  it('Bash biasa diabaikan, Bash latar ikut', () => {
    const tugas = tugasDariItems(
      [
        kartuTool(1, 'Bash', { command: 'ls' }, 'ok', 'file'),
        kartuTool(2, 'Bash', { command: 'npm test', run_in_background: true }, 'jalan', null)
      ],
      WAKTU
    )
    expect(tugas).toHaveLength(1)
    expect(tugas[0]).toMatchObject({ jenis: 'latar', nama: 'npm test', status: 'jalan' })
  })

  it('status mengikuti keadaan kartu, hasil ringkas satu baris', () => {
    const tugas = tugasDariItems(
      [
        kartuTool(1, 'Task', { description: 'x' }, 'gagal', 'Exit 1:\nTS2322 di Node.tsx'),
        kartuTool(2, 'Task', { description: 'y' }, 'ok', '\n\nberes semua')
      ],
      WAKTU
    )
    expect(tugas[0]?.status).toBe('galat')
    expect(tugas[0]?.hasil).toBe('Exit 1:')
    expect(tugas[1]?.status).toBe('selesai')
    expect(tugas[1]?.hasil).toBe('beres semua')
  })

  it('kartu lain dan kartu hidup tanpa id event diabaikan/diamkan', () => {
    const tugas = tugasDariItems(
      [
        kartuTool(1, 'Read', { file_path: 'a.ts' }, 'ok', 'isi'),
        { ...kartuTool(2, 'Task', { description: 'hidup' }, 'jalan', null), id: 'alat-hidup' }
      ],
      WAKTU
    )
    expect(tugas).toHaveLength(1)
    expect(tugas[0]?.mulai).toBeNull()
  })
})

describe('ringkasan status tugas', () => {
  const tugas: Tugas[] = [
    { id: 'a', jenis: 'subagent', nama: 'A', status: 'jalan', mulai: 0, akhir: null, hasil: null },
    { id: 'b', jenis: 'latar', nama: 'B', status: 'selesai', mulai: 0, akhir: 61_000, hasil: null },
    { id: 'c', jenis: 'latar', nama: 'C', status: 'galat', mulai: 0, akhir: 1_000, hasil: null }
  ]

  it('jumlah jalan dan teks chip', () => {
    expect(jumlahJalanTugas(tugas)).toBe(1)
    expect(teksChipTugas(tugas)).toBe('1/3')
    expect(teksChipTugas([])).toBe('0/0')
  })

  it('durasi: jalan sampai sekarang, selesai sampai akhir', () => {
    expect(durasiTugas(tugas[0]!, 72_000)).toBe(72_000)
    expect(durasiTugas(tugas[1]!, 999_999)).toBe(61_000)
    expect(durasiTugas({ ...tugas[0]!, mulai: null }, 72_000)).toBeNull()
  })

  it('label durasi pendek', () => {
    expect(labelDurasiTugas(tugas[0]!, 38_000)).toBe('38 dtk')
    expect(labelDurasiTugas(tugas[1]!, 0)).toBe('1m 01s')
    expect(labelDurasiTugas({ ...tugas[1]!, akhir: 3_785_000 }, 0)).toBe('1j 03m')
    expect(labelDurasiTugas({ ...tugas[0]!, mulai: null }, 0)).toBeNull()
  })
})

describe('ringkasHasilTugas', () => {
  it('null untuk keluaran kosong dan potong yang panjang', () => {
    expect(ringkasHasilTugas(null)).toBeNull()
    expect(ringkasHasilTugas('\n \n')).toBeNull()
    expect(ringkasHasilTugas('x'.repeat(200))).toHaveLength(120)
    expect(ringkasHasilTugas('x'.repeat(200))!.endsWith('…')).toBe(true)
  })
})
