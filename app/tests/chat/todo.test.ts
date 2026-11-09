import { describe, expect, it } from 'vitest'
import type { ItemChat } from '../../src/renderer/chat/pesan'
import { progresTodo, teksProgres, todosDariMasukan, todosTerakhir } from '../../src/renderer/chat/todo'

/** Kartu tool dari masukan JSON (seperti yang dihasilkan `uraiEvent`). */
function kartu(id: string, alat: string, masukan: unknown): ItemChat {
  return {
    jenis: 'tool',
    id,
    alat,
    ringkas: alat,
    masukan: JSON.stringify(masukan),
    keluaran: null,
    gambar: [],
    keadaan: 'ok'
  }
}

const TODOS_A = {
  todos: [
    { content: 'Petakan kode lama', status: 'completed', activeForm: 'Memetakan kode lama' },
    { content: 'Pisahkan sesi', status: 'in_progress', activeForm: 'Memisahkan sesi' },
    { content: 'Jalankan test', status: 'pending', activeForm: 'Menjalankan test' }
  ]
}
const TODOS_B = {
  todos: [
    { content: 'Petakan kode lama', status: 'completed', activeForm: '' },
    { content: 'Pisahkan sesi', status: 'completed', activeForm: '' },
    { content: 'Jalankan test', status: 'in_progress', activeForm: '' }
  ]
}

describe('todosDariMasukan', () => {
  it('baca todos valid lengkap dengan activeForm', () => {
    const todos = todosDariMasukan(TODOS_A)
    expect(todos).not.toBeNull()
    expect(todos!.map((t) => [t.konten, t.status, t.label])).toEqual([
      ['Petakan kode lama', 'completed', 'Memetakan kode lama'],
      ['Pisahkan sesi', 'in_progress', 'Memisahkan sesi'],
      ['Jalankan test', 'pending', 'Menjalankan test']
    ])
  })

  it('status tak dikenal jatuh ke pending, baris kosong dibuang', () => {
    const todos = todosDariMasukan({
      todos: [
        { content: '  ', status: 'pending' },
        { content: 'Isi', status: 'ngawur' },
        'rusak',
        null
      ]
    })
    expect(todos).toEqual([{ konten: 'Isi', status: 'pending', label: '' }])
  })

  it('null bila bentuknya bukan TodoWrite', () => {
    expect(todosDariMasukan({ command: 'ls' })).toBeNull()
    expect(todosDariMasukan({ todos: 'bukan-array' })).toBeNull()
    expect(todosDariMasukan({ todos: [] })).toBeNull()
  })
})

describe('todosTerakhir', () => {
  it('ambil TodoWrite terakhir, bukan yang lama', () => {
    const items = [
      kartu('a1', 'Bash', { command: 'ls' }),
      kartu('a2', 'TodoWrite', TODOS_A),
      kartu('a3', 'Edit', { file_path: 'x.ts' }),
      kartu('a4', 'TodoWrite', TODOS_B)
    ]
    expect(todosTerakhir(items)![2]).toEqual({
      konten: 'Jalankan test',
      status: 'in_progress',
      label: ''
    })
  })

  it('lewati kartu yang masih bertumbuh (JSON setengah jadi)', () => {
    const items: ItemChat[] = [
      kartu('a1', 'TodoWrite', TODOS_A),
      { jenis: 'tool', id: 'alat-hidup', alat: 'TodoWrite', ringkas: '', masukan: '{"todos":[{"con', keluaran: null, gambar: [], keadaan: 'jalan' }
    ]
    expect(todosTerakhir(items)).toHaveLength(3)
  })

  it('null bila belum ada todo sama sekali', () => {
    expect(todosTerakhir([kartu('a1', 'Bash', { command: 'ls' })])).toBeNull()
    expect(todosTerakhir([])).toBeNull()
  })
})

describe('progres & teks progres', () => {
  it('hitung selesai/total dan bentuk "2/5"', () => {
    const todos = todosDariMasukan(TODOS_A)!
    expect(progresTodo(todos)).toEqual({ selesai: 1, total: 3 })
    expect(teksProgres(todos)).toBe('1/3')
    expect(teksProgres(todosDariMasukan(TODOS_B)!)).toBe('2/3')
  })
})
