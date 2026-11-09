import { describe, expect, it } from 'vitest'
import type { EventChat } from '@shared/tipe'
import {
  BATAS_GAMBAR_ALAT,
  ID_HIDUP,
  diffBaris,
  diffDariTool,
  gabungkanCli,
  gambarDariHasilAlat,
  judulCli,
  jawabanPertanyaan,
  masukanTeks,
  pecahSaran,
  pesanBelumTerjawab,
  ringkasJawaban,
  ringkasAlat,
  susunPesan,
  tambahDelta,
  uraiDelta,
  uraiEvent
} from '../../src/renderer/chat/pesan'

/** Bikin baris `event` palsu; `isi` disimpan sebagai JSON seperti di database. */
function ev(id: number, jenis: string, isi: unknown, parent: string | null = null): EventChat {
  return { id, node_id: 1, jenis, isi: JSON.stringify(isi), parent_tool_id: parent, waktu: '' }
}

const user = (teks: string) => ({ type: 'user', message: { role: 'user', content: teks } })
const asisten = (...content: unknown[]) => ({
  type: 'assistant',
  message: { role: 'assistant', content }
})

describe('uraiEvent', () => {
  it('pesan user biasa jadi satu balon', () => {
    const item = uraiEvent(ev(1, 'pesan_user', user('halo')))
    expect(item).toEqual([{ jenis: 'user', id: 'e1', teks: 'halo', lampiran: [] }])
  })

  it('suntikan CLI (isi skill) tidak jadi balon (T-117)', () => {
    const suntikan = {
      type: 'user',
      message: {
        role: 'user',
        content: [
          { type: 'text', text: 'Base directory for this skill: C:\\skills\\claude-design' }
        ]
      }
    }
    expect(uraiEvent(ev(1, 'suntikan', suntikan))).toEqual([])
    // Data lama: tersimpan sebagai `pesan_user` dengan isi berbentuk blok.
    expect(uraiEvent(ev(2, 'pesan_user', suntikan))).toEqual([])
  })

  it('lampiran pesan user ikut jadi isi balon: gambar bertanda, berkas lainnya chip', () => {
    const item = uraiEvent(
      ev(2, 'pesan_user', {
        type: 'user',
        message: { role: 'user', content: 'cek ini' },
        lampiran: [
          {
            nama: 'tangkapan.png',
            mime: 'image/png',
            ukuran: 2048,
            jalur: 'C:/data/lampiran/1/tangkapan.png',
            gambar: true,
            thumb: 'data:image/jpeg;base64,AAA'
          },
          {
            nama: 'log.txt',
            mime: 'text/plain',
            ukuran: 12,
            jalur: null,
            gambar: false,
            thumb: null
          }
        ]
      })
    )
    expect(item).toEqual([
      {
        jenis: 'user',
        id: 'e2',
        teks: 'cek ini',
        lampiran: [
          {
            nama: 'tangkapan.png',
            ukuran: 2048,
            gambar: true,
            thumb: 'data:image/jpeg;base64,AAA',
            jalur: 'C:/data/lampiran/1/tangkapan.png'
          },
          { nama: 'log.txt', ukuran: 12, gambar: false, thumb: null, jalur: null }
        ]
      }
    ])
  })

  it('pesan user yang hanya berisi lampiran tetap tampil', () => {
    const item = uraiEvent(
      ev(3, 'pesan_user', {
        type: 'user',
        message: { role: 'user', content: '' },
        lampiran: [{ nama: 'a.png', mime: 'image/png', ukuran: 10, gambar: true }]
      })
    )
    expect(item.map((i) => i.jenis)).toEqual(['user'])
    expect(item[0] && 'lampiran' in item[0] ? item[0].lampiran.length : 0).toBe(1)
  })

  it('teks dan thinking di satu baris jadi dua item, urut sesuai blok', () => {
    const item = uraiEvent(
      ev(
        2,
        'teks',
        asisten({ type: 'thinking', thinking: 'mikir' }, { type: 'text', text: 'jawab' })
      )
    )
    expect(item.map((i) => i.jenis)).toEqual(['thinking', 'teks'])
  })

  it('blok kosong dilewati', () => {
    expect(uraiEvent(ev(3, 'teks', asisten({ type: 'text', text: '   ' })))).toEqual([])
  })

  it('tool_use jadi kartu tool dengan label manusia', () => {
    const item = uraiEvent(
      ev(
        4,
        'tool_use',
        asisten({ type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: 'a.ts' } })
      )
    )
    expect(item).toHaveLength(1)
    expect(item[0]).toMatchObject({ jenis: 'tool', ringkas: 'Baca a.ts', keadaan: 'jalan' })
  })

  it('tool ubah berkas menambah kartu diff', () => {
    const item = uraiEvent(
      ev(
        5,
        'tool_use',
        asisten({
          type: 'tool_use',
          id: 'toolu_2',
          name: 'Edit',
          input: { file_path: 'src/a.ts', old_string: 'satu\ndua', new_string: 'satu\ntiga' }
        })
      )
    )
    const diff = item.find((i) => i.jenis === 'diff')
    expect(diff).toMatchObject({ berkas: 'src/a.ts', ditambah: 1, dibuang: 1 })
  })

  it('diff Edit belum dianggap terapan sebelum hasil alat datang (T-101)', () => {
    const edit = (id: string): EventChat =>
      ev(
        1,
        'tool_use',
        asisten({
          type: 'tool_use',
          id,
          name: 'Edit',
          input: { file_path: 'src/a.ts', old_string: 'satu', new_string: 'dua' }
        })
      )
    const hasilAlat = (id: string, galat: boolean): EventChat =>
      ev(2, 'tool_result', {
        type: 'user',
        message: {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: id, content: 'x', is_error: galat }]
        }
      })
    const keadaanDiff = (daftar: EventChat[]): unknown =>
      (susunPesan(daftar).find((i) => i.jenis === 'diff') as { keadaan: string }).keadaan
    expect(keadaanDiff([edit('t1')])).toBe('jalan')
    expect(keadaanDiff([edit('t1'), hasilAlat('t1', false)])).toBe('ok')
    expect(keadaanDiff([edit('t1'), hasilAlat('t1', true)])).toBe('gagal')
  })

  it('kartu izin membawa pilihan dan jawaban "terus" (T-102)', () => {
    const items = susunPesan([
      ev(1, 'izin', {
        id: 'r1',
        alat: 'Edit',
        ringkas: 'Mengubah a.ts',
        detail: null,
        pilihan: { label: 'terima semua edit di chat ini', keterangan: 'ket' }
      }),
      ev(2, 'izin_jawab', { id: 'r1', boleh: true, terus: true })
    ])
    expect(items[0]).toMatchObject({
      jenis: 'izin',
      pilihan: { label: 'terima semua edit di chat ini', keterangan: 'ket' },
      jawab: 'terus'
    })
    const tanpa = susunPesan([ev(3, 'izin', { id: 'r2', alat: 'Bash', ringkas: 'x' })])
    expect(tanpa[0]).toMatchObject({ pilihan: null, jawab: null })
  })

  it('event rusak atau bukan objek diabaikan', () => {
    expect(uraiEvent({ ...ev(6, 'teks', {}), isi: 'bukan json' })).toEqual([])
  })
})

describe('gambarDariHasilAlat', () => {
  const PNG = 'iVBORw0KGgo='
  const blok = (media: string, data: string): unknown => ({
    type: 'image',
    source: { type: 'base64', media_type: media, data }
  })

  it('mengubah blok gambar base64 jadi data URL dan mengabaikan yang lain', () => {
    const isi = gambarDariHasilAlat([
      { type: 'text', text: 'ok' },
      blok('image/png', PNG),
      blok('text/html', 'PGI+'),
      { type: 'image', source: { type: 'url', url: 'https://x/a.png' } }
    ])
    expect(isi).toEqual([`data:image/png;base64,${PNG}`])
  })

  it('bukan array → kosong, dan dibatasi jumlahnya', () => {
    expect(gambarDariHasilAlat('teks')).toEqual([])
    const banyak = Array.from({ length: 20 }, () => blok('image/png', PNG))
    expect(gambarDariHasilAlat(banyak)).toHaveLength(BATAS_GAMBAR_ALAT)
  })

  it('susunPesan menempelkan gambar hasil tool ke kartunya', () => {
    const items = susunPesan([
      ev(
        1,
        'tool_use',
        asisten({ type: 'tool_use', id: 'toolu_9', name: 'Read', input: { file_path: 'a.png' } })
      ),
      ev(2, 'tool_result', {
        type: 'user',
        message: {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 'toolu_9', content: [blok('image/png', PNG)] }
          ]
        }
      })
    ])
    const tool = items.find((i) => i.jenis === 'tool')
    expect(tool).toMatchObject({ gambar: [`data:image/png;base64,${PNG}`], keadaan: 'ok' })
  })
})

describe('susunPesan', () => {
  it('menempelkan hasil tool ke kartu tool yang cocok', () => {
    const items = susunPesan([
      ev(
        1,
        'tool_use',
        asisten({ type: 'tool_use', id: 'toolu_1', name: 'Bash', input: { command: 'ls' } })
      ),
      ev(2, 'tool_result', {
        type: 'user',
        message: {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'a.ts' }]
        }
      })
    ])
    const tool = items.find((i) => i.jenis === 'tool')
    expect(tool).toMatchObject({ ringkas: 'Jalankan perintah', keluaran: 'a.ts', keadaan: 'ok' })
  })

  it('is_error membuat kartu jadi gagal', () => {
    const items = susunPesan([
      ev(
        1,
        'tool_use',
        asisten({ type: 'tool_use', id: 'toolu_2', name: 'Read', input: { file_path: 'x' } })
      ),
      ev(2, 'tool_result', {
        type: 'user',
        message: {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 'toolu_2', content: 'tidak ada', is_error: true }
          ]
        }
      })
    ])
    expect(items.find((i) => i.jenis === 'tool')).toMatchObject({ keadaan: 'gagal' })
  })

  it('hasil tool tanpa kartu pasangannya tidak membuat item baru', () => {
    const items = susunPesan([
      ev(1, 'tool_result', {
        type: 'user',
        message: {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: 'hilang', content: 'x' }]
        }
      })
    ])
    expect(items).toEqual([])
  })

  it('urutan pesan user, teks, tool, teks tetap', () => {
    const items = susunPesan([
      ev(1, 'pesan_user', user('halo')),
      ev(2, 'teks', asisten({ type: 'text', text: 'siap' })),
      ev(
        3,
        'tool_use',
        asisten({ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: 'a' } })
      ),
      ev(4, 'teks', asisten({ type: 'text', text: 'selesai' }))
    ])
    expect(items.map((i) => i.jenis)).toEqual(['user', 'teks', 'tool', 'teks'])
  })
})

describe('diffBaris', () => {
  it('mempertahankan baris sama sebagai konteks', () => {
    expect(diffBaris('a\nb\nc', 'a\nB\nc')).toEqual([
      { tanda: ' ', teks: 'a' },
      { tanda: '-', teks: 'b' },
      { tanda: '+', teks: 'B' },
      { tanda: ' ', teks: 'c' }
    ])
  })

  it('teks kosong jadi hanya tambahan atau hanya buangan', () => {
    expect(diffBaris('', 'x')).toEqual([{ tanda: '+', teks: 'x' }])
    expect(diffBaris('x', '')).toEqual([{ tanda: '-', teks: 'x' }])
  })

  it('MultiEdit menggabung beberapa potongan dengan pemisah', () => {
    const d = diffDariTool('MultiEdit', {
      file_path: 'a.ts',
      edits: [
        { old_string: 'x', new_string: 'y' },
        { old_string: 'p', new_string: 'q' }
      ]
    })
    expect(d?.baris.filter((b) => b.tanda === ' ')).toEqual([{ tanda: ' ', teks: '⋯' }])
    expect(d).toMatchObject({ ditambah: 2, dibuang: 2 })
  })

  it('tool bukan pengubah berkas tidak menghasilkan diff', () => {
    expect(diffDariTool('Read', { file_path: 'a.ts' })).toBeNull()
  })
})

describe('teks bertahap', () => {
  it('membaca delta Claude dan commandcode', () => {
    const claude = {
      type: 'stream_event',
      event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'ha' } }
    }
    expect(uraiDelta(claude)).toEqual({ jenis: 'teks', teks: 'ha' })
    const cmd = { type: 'event', event: { type: 'text_delta', delta: 'lo' } }
    expect(uraiDelta(cmd)).toEqual({ jenis: 'teks', teks: 'lo' })
    const pikir = {
      type: 'stream_event',
      event: { delta: { type: 'thinking_delta', thinking: 'hm' } }
    }
    expect(uraiDelta(pikir)).toEqual({ jenis: 'thinking', teks: 'hm' })
  })

  it('delta lain diabaikan', () => {
    expect(
      uraiDelta({
        type: 'stream_event',
        event: { delta: { type: 'input_json_delta', partial_json: '{}' } }
      })
    ).toBeNull()
    expect(uraiDelta('bukan objek')).toBeNull()
  })

  it('delta sejenis menempel ke balon hidup, beda jenis mulai balon baru', () => {
    const satu = tambahDelta([], { jenis: 'teks', teks: 'ha' })
    const dua = tambahDelta(satu, { jenis: 'teks', teks: 'lo' })
    expect(dua).toEqual([{ jenis: 'teks', id: ID_HIDUP, teks: 'halo', dariSubagent: false }])
    const tiga = tambahDelta(dua, { jenis: 'thinking', teks: 'hm' })
    expect(tiga.map((i) => i.jenis)).toEqual(['teks', 'thinking'])
  })
})

describe('label tool', () => {
  it('memakai nama berkas pendek dan bahasa Indonesia', () => {
    expect(ringkasAlat('Write', { file_path: 'a/b/c.ts' })).toBe('Tulis c.ts')
    expect(ringkasAlat('mystery', {})).toBe('mystery')
  })

  it('kartu pemanggilan skill menyebut nama skill-nya (T-117)', () => {
    expect(ringkasAlat('Skill', { skill: 'claude-design' })).toBe('Muat skill claude-design')
    expect(ringkasAlat('Skill', {})).toBe('Muat skill')
  })

  it('perintah shell ditampilkan apa adanya, masukan lain sebagai JSON', () => {
    expect(masukanTeks({ command: 'npm test' })).toBe('npm test')
    expect(masukanTeks({ file_path: 'a.ts' })).toBe('{\n  "file_path": "a.ts"\n}')
  })
})

describe('kartu izin', () => {
  it('permintaan izin jadi kartu yang belum dijawab', () => {
    const [kartu] = uraiEvent(
      ev(1, 'izin', { id: 'p1', alat: 'tulis_berkas', ringkas: 'Tulis a.ts', detail: 'isi' })
    )
    expect(kartu).toEqual({
      jenis: 'izin',
      id: 'e1',
      kode: 'p1',
      alat: 'tulis_berkas',
      ringkas: 'Tulis a.ts',
      detail: 'isi',
      pilihan: null,
      pertanyaan: null,
      jawab: null,
      jawaban: null
    })
  })

  it('AskUserQuestion jadi kartu pertanyaan dan jawabannya menempel ke kartu', () => {
    const items = susunPesan([
      ev(1, 'izin', {
        id: 'q1',
        alat: 'AskUserQuestion',
        ringkas: 'Agent bertanya',
        detail: null,
        pertanyaan: [
          { pertanyaan: 'Lanjut?', judul: 'Mockup', banyak: false, pilihan: [{ label: 'Ya' }] }
        ]
      }),
      ev(2, 'izin_jawab', { id: 'q1', boleh: true, jawaban: { 'Lanjut?': 'Ya' } })
    ])
    expect(items[0]).toMatchObject({
      pertanyaan: [
        {
          pertanyaan: 'Lanjut?',
          judul: 'Mockup',
          banyak: false,
          pilihan: [{ label: 'Ya', keterangan: '' }]
        }
      ],
      jawab: 'boleh',
      jawaban: { 'Lanjut?': 'Ya' }
    })
  })

  it('jawaban izin menandai kartunya sendiri, bukan jadi balon baru', () => {
    const items = susunPesan([
      ev(1, 'izin', {
        id: 'p1',
        alat: 'jalankan_perintah',
        ringkas: 'Jalankan: npm test',
        detail: null
      }),
      ev(2, 'izin_jawab', { id: 'p1', boleh: false })
    ])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ jenis: 'izin', jawab: 'jangan' })
  })
})

describe('galat login Claude (T-108)', () => {
  const galatAuth = {
    type: 'assistant',
    error: 'authentication_failed',
    is_api_error_message: true,
    api_error_status: 401,
    message: {
      role: 'assistant',
      content: [{ type: 'text', text: 'Failed to authenticate: OAuth token revoked.' }]
    }
  }

  it('teks galat autentikasi jadi kartu login, bukan balon jawaban', () => {
    expect(uraiEvent(ev(7, 'teks', galatAuth))).toEqual([
      { jenis: 'login', id: 'e7b0', pesan: 'Failed to authenticate: OAuth token revoked.' }
    ])
  })

  it('teks asisten biasa tetap balon jawaban', () => {
    const [item] = uraiEvent(ev(8, 'teks', asisten({ type: 'text', text: 'Halo' })))
    expect(item.jenis).toBe('teks')
  })

  it('pesanBelumTerjawab mengambil pesan user terakhir sebelum kartu', () => {
    const items = susunPesan([ev(1, 'pesan_user', user('singkat aja')), ev(2, 'teks', galatAuth)])
    expect(items.map((i) => i.jenis)).toEqual(['user', 'login'])
    expect(pesanBelumTerjawab(items, 1)).toBe('singkat aja')
    expect(pesanBelumTerjawab(items, 0)).toBeNull()
  })
})

describe('pecahSaran', () => {
  it('memisahkan akhiran (Recommended) dari label', () => {
    expect(pecahSaran('Menu / tidak muncul (Recommended)')).toEqual({
      teks: 'Menu / tidak muncul',
      saran: true
    })
    expect(pecahSaran('Oke (disarankan) ')).toEqual({ teks: 'Oke', saran: true })
  })

  it('label biasa dibiarkan, kurung di tengah tidak ikut dipotong', () => {
    expect(pecahSaran('Mau diubah')).toEqual({ teks: 'Mau diubah', saran: false })
    expect(pecahSaran('Fitur (skill) lain')).toEqual({ teks: 'Fitur (skill) lain', saran: false })
  })
})

describe('jawaban kartu pertanyaan dengan ketikan sendiri', () => {
  const q = {
    pertanyaan: 'Pilih?',
    judul: '',
    banyak: true,
    pilihan: [
      { label: 'Menu / (skill)', keterangan: '' },
      { label: 'Menu @', keterangan: '' }
    ]
  }

  it('jawabanPertanyaan menggabung pilihan dan ketikan, melewatkan yang kosong', () => {
    expect(jawabanPertanyaan(['A', 'B'], '  lainnya ')).toBe('A, B, lainnya')
    expect(jawabanPertanyaan([], 'hanya ketikan')).toBe('hanya ketikan')
    expect(jawabanPertanyaan(['A'], '   ')).toBe('A')
  })

  it('ringkasJawaban memisahkan pilihan yang dikenal dari ketikan', () => {
    expect(ringkasJawaban(q, 'Menu / (skill), Menu @, tambah gambar, ya')).toEqual({
      pilihan: ['Menu / (skill)', 'Menu @'],
      tulisan: 'tambah gambar, ya'
    })
    expect(ringkasJawaban(q, 'terserah kamu')).toEqual({ pilihan: [], tulisan: 'terserah kamu' })
    expect(ringkasJawaban(q, 'ketikan dulu, Menu @')).toEqual({
      pilihan: ['Menu @'],
      tulisan: 'ketikan dulu'
    })
    expect(ringkasJawaban(q, undefined)).toEqual({ pilihan: [], tulisan: '' })
  })
})

describe('kartu cadangan pesan CLI (T-122)', () => {
  const hook = (id: number, sub: string) =>
    ev(id, 'cli_lain', {
      type: 'system',
      subtype: sub,
      hook_name: 'PreToolUse:Bash',
      outcome: 'success'
    })

  it('pesan cli_lain jadi satu kartu dengan judul dan JSON mentah', () => {
    const [k] = uraiEvent(
      ev(1, 'cli_lain', { type: 'system', subtype: 'api_retry', attempt: 2, max_retries: 5 })
    )
    expect(k).toMatchObject({
      jenis: 'cli',
      judul: 'Mencoba lagi (2 dari 5)',
      kode: 'api_retry',
      anak: []
    })
    expect(k.jenis === 'cli' && JSON.parse(k.mentah).attempt).toBe(2)
  })

  it('judul cadangan memakai subtype atau tipe', () => {
    expect(judulCli({ type: 'system', subtype: 'status' })).toBe('Pesan CLI: status')
    expect(judulCli({ type: 'tool_progress' })).toBe('Pesan CLI: tool_progress')
    expect(judulCli({ type: 'system', subtype: 'hook_started', hook_name: 'X' })).toBe(
      'Hook X jalan'
    )
  })

  it('pesan beruntun digabung, satu pesan tidak', () => {
    const satu = susunPesan([hook(1, 'hook_started')])
    expect(satu).toHaveLength(1)
    expect(satu[0]).toMatchObject({ jenis: 'cli', anak: [] })

    const dua = susunPesan([
      hook(1, 'hook_started'),
      hook(2, 'hook_response'),
      ev(3, 'teks', asisten({ type: 'text', text: 'ok' }))
    ])
    expect(dua).toHaveLength(2)
    expect(dua[0]).toMatchObject({ jenis: 'cli', judul: '2 pesan CLI lain', kode: 'hook' })
    expect(dua[0].jenis === 'cli' && dua[0].anak).toHaveLength(2)
  })

  it('gabungan beda kategori tidak punya kode', () => {
    const g = gabungkanCli(
      susunPesan([
        hook(1, 'hook_started'),
        ev(2, 'cli_lain', { type: 'system', subtype: 'status' })
      ])
    )
    expect(g[0]).toMatchObject({ kode: '' })
  })
})
