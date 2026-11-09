import { describe, expect, it } from 'vitest'
import type { EventChat } from '@shared/tipe'
import {
  BATAS_GAMBAR_ALAT,
  ID_ALAT_HIDUP,
  ID_HIDUP,
  diffBaris,
  diffDariTool,
  gambarDariHasilAlat,
  jawabanPertanyaan,
  masukanTeks,
  pecahSaran,
  pesanBelumTerjawab,
  ringkasJawaban,
  ringkasAlat,
  susunPesan,
  suntikanCli,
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

  it('suntikan CLI sesudah /compact tidak jadi balon user (A44 lanjutan T-117)', () => {
    expect(
      uraiEvent(
        ev(
          1,
          'pesan_user',
          user(
            'This session is being continued from a previous conversation that ran out of context.'
          )
        )
      )
    ).toEqual([])
    expect(
      uraiEvent(
        ev(2, 'pesan_user', user('<local-command-stdout>Compacted </local-command-stdout>'))
      )
    ).toEqual([])
    // Ketikan user yang mirip tetap tampil apa adanya.
    expect(uraiEvent(ev(3, 'pesan_user', user('tolong ringkas percakapan ini')))).toHaveLength(1)
    expect(suntikanCli('halo')).toBe(false)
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
            mime: 'image/png',
            gambar: true,
            thumb: 'data:image/jpeg;base64,AAA',
            jalur: 'C:/data/lampiran/1/tangkapan.png'
          },
          {
            nama: 'log.txt',
            ukuran: 12,
            mime: 'text/plain',
            gambar: false,
            thumb: null,
            jalur: null
          }
        ]
      }
    ])
  })

  it('lampiran tanpa mime (data lama) tetap tampil dengan mime kosong', () => {
    const item = uraiEvent(
      ev(4, 'pesan_user', {
        type: 'user',
        message: { role: 'user', content: 'ini lampiran lama' },
        lampiran: [{ nama: 'catatan.txt', ukuran: 9, gambar: false, thumb: null, jalur: null }]
      })
    )
    const lampiran = item[0] && 'lampiran' in item[0] ? item[0].lampiran : []
    expect(lampiran[0]?.mime).toBe('')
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
    expect(item[0]).toMatchObject({ jenis: 'tool', ringkas: 'a.ts', keadaan: 'jalan' })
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
    expect(tool).toMatchObject({ ringkas: 'ls', keluaran: 'a.ts', keadaan: 'ok' })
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

  it('delta lain diabaikan, potongan JSON tool jadi delta alat (B19)', () => {
    expect(
      uraiDelta({
        type: 'stream_event',
        event: { delta: { type: 'input_json_delta', partial_json: '{"command":' } }
      })
    ).toEqual({ jenis: 'alat', alat: null, potonganJson: '{"command":' })
    expect(uraiDelta({ type: 'stream_event', event: { delta: { type: 'bukan' } } })).toBeNull()
    expect(uraiDelta('bukan objek')).toBeNull()
  })

  it('delta sejenis menempel ke balon hidup, beda jenis mulai balon baru', () => {
    const satu = tambahDelta([], { jenis: 'teks', teks: 'ha' })
    const dua = tambahDelta(satu, { jenis: 'teks', teks: 'lo' })
    expect(dua).toEqual([{ jenis: 'teks', id: ID_HIDUP, teks: 'halo', dariSubagent: false }])
    const tiga = tambahDelta(dua, { jenis: 'thinking', teks: 'hm' })
    expect(tiga.map((i) => i.jenis)).toEqual(['teks', 'thinking'])
  })

  it('delta alat (B19): kartu tumbuh progresif, nama & ringkasan ikut terisi', () => {
    // Potongan JSON datang sebelum nama tool diketahui.
    const mulai = tambahDelta([], { jenis: 'alat', alat: null, potonganJson: '{"command":"' })
    expect(mulai).toHaveLength(1)
    expect(mulai[0]).toMatchObject({ jenis: 'tool', id: ID_ALAT_HIDUP, alat: '' })
    // Nama tool diketahui + parameter bertambah.
    const bernama = tambahDelta(mulai, { jenis: 'alat', alat: 'Bash', potonganJson: '' })
    const isi = tambahDelta(bernama, { jenis: 'alat', alat: null, potonganJson: 'npm test"}' })
    expect(isi[0]).toMatchObject({
      alat: 'Bash',
      ringkas: 'npm test',
      masukan: '{"command":"npm test"}'
    })
    // Balon teks berikutnya tidak menempel ke kartu alat.
    const teks = tambahDelta(isi, { jenis: 'teks', teks: 'ha' })
    expect(teks.map((i) => i.jenis)).toEqual(['tool', 'teks'])
  })

  it('delta alat tidak menimpa balon teks hidup yang sudah ada di depan', () => {
    const teks = tambahDelta([], { jenis: 'teks', teks: 'ha' })
    const kartu = tambahDelta(teks, { jenis: 'alat', alat: 'Read', potonganJson: '' })
    expect(kartu.map((i) => i.jenis)).toEqual(['teks', 'tool'])
    expect(kartu[1]).toMatchObject({ id: ID_ALAT_HIDUP, alat: 'Read' })
  })
})

describe('label tool', () => {
  it('memakai nama berkas pendek dan bahasa Indonesia', () => {
    // Sejak B17: nama tool sudah di kepala kartu, ringkasannya hanya isi penting.
    expect(ringkasAlat('Write', { file_path: 'a/b/c.ts' })).toBe('c.ts')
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
