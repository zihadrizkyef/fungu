/** Uji logika menu pemicu `#` dan `$` serta mention bergrup di kotak tulis (T-130). */
import { describe, expect, it } from 'vitest'
import type { ChatRujukan, PerintahClaude, SubagentClaude } from '../../src/shared/tipe'
import {
  bacaPemicu,
  cuplik,
  entriChat,
  entriPerintah,
  entriSkill,
  LABEL_STATUS,
  saringChat,
  saringSkill,
  saringSubagent,
  sisipkanKata,
  susunMention,
  teksRujukanChat
} from '../../src/renderer/chat/pemicu'

const p = (
  nama: string,
  grup: PerintahClaude['grup'],
  deskripsi = '',
  asal = ''
): PerintahClaude => ({
  nama,
  deskripsi,
  petunjuk: '',
  grup,
  asal
})

const agen = (nama: string, deskripsi = ''): SubagentClaude => ({ nama, deskripsi, model: '' })

const chat = (
  id: number,
  nama: string,
  grup = '',
  status: ChatRujukan['status'] = 'nunggu'
): ChatRujukan => ({ id, nama, grup, status })

describe('bacaPemicu untuk # dan $', () => {
  it('mengenali # dan $ di awal teks atau setelah spasi', () => {
    expect(bacaPemicu('#', 1)).toEqual({ jenis: '#', awal: 0, kueri: '' })
    expect(bacaPemicu('lihat #log', 10)).toEqual({ jenis: '#', awal: 6, kueri: 'log' })
    expect(bacaPemicu('pakai $cla', 10)).toEqual({ jenis: '$', awal: 6, kueri: 'cla' })
    expect(bacaPemicu('baris\n$', 7)).toEqual({ jenis: '$', awal: 6, kueri: '' })
  })

  it('tidak memicu di tengah kata (tagar/harga menempel) atau saat diikuti angka', () => {
    expect(bacaPemicu('kata#tagar', 10)).toBeNull()
    expect(bacaPemicu('#1 prioritas', 11)).toBeNull()
    expect(bacaPemicu('harga $5 saja', 12)).toBeNull()
  })

  it('/ tetap hanya di awal pesan', () => {
    expect(bacaPemicu('halo /rev', 9)).toBeNull()
  })
})

describe('sisipkanKata', () => {
  it('mengganti karakter pemicu dan menaruh kursor setelah spasi', () => {
    const teks = 'lihat #log dong'
    const pemicu = bacaPemicu(teks, 10)!
    expect(sisipkanKata(teks, pemicu, 10, 'rujukan chat “Log” (#7)')).toEqual({
      teks: 'lihat rujukan chat “Log” (#7)  dong',
      kursor: 30
    })
  })
})

describe('saringSkill', () => {
  const semua = [
    p('compact', 'perintah', 'Ringkas'),
    p('claude-design', 'skill', 'Mockup HTML'),
    p('simplify', 'skill', 'Rapikan kode'),
    p('eng:debug', 'plugin', 'Debug terstruktur')
  ]

  it('hanya skill, perintah bawaan dan plugin dibuang', () => {
    expect(saringSkill(semua, '').map((x) => x.nama)).toEqual(['claude-design', 'simplify'])
  })

  it('kueri menyaring nama dan deskripsi', () => {
    expect(saringSkill(semua, 'mockup').map((x) => x.nama)).toEqual(['claude-design'])
    expect(saringSkill(semua, 'zzz')).toEqual([])
  })
})

describe('entriPerintah dan entriSkill', () => {
  const semua = [p('compact', 'perintah', 'Ringkas'), p('claude-design', 'skill', 'Mockup')]

  it('nama disisipkan dengan garis miring, kepala grup hanya di menu /', () => {
    expect(entriPerintah(semua, '')).toEqual([
      { grup: 'Perintah', nama: 'compact', ket: 'Ringkas', asal: '', sisip: '/compact' },
      { grup: 'Skill', nama: 'claude-design', ket: 'Mockup', asal: '', sisip: '/claude-design' }
    ])
    expect(entriSkill(semua, '')).toEqual([
      { grup: '', nama: 'claude-design', ket: 'Mockup', asal: '', sisip: '/claude-design' }
    ])
  })
})

describe('saringChat dan teksRujukanChat', () => {
  const daftar = [
    chat(1, 'Perbaiki login', 'Olsera POS', 'jalan'),
    chat(2, 'Rapikan kartu', 'Olsera POS', 'beres'),
    chat(3, 'Catatan rilis', 'Pribadi')
  ]

  it('nama yang diawali kueri lebih dulu, lalu nama, lalu jalur grup', () => {
    expect(saringChat(daftar, 'rap').map((c) => c.id)).toEqual([2])
    expect(saringChat(daftar, 'pos').map((c) => c.id)).toEqual([1, 2])
    expect(saringChat(daftar, '').map((c) => c.nama)).toEqual([
      'Catatan rilis',
      'Perbaiki login',
      'Rapikan kartu'
    ])
  })

  it('hasil dibatasi dan kueri tak cocok mengosongkan daftar', () => {
    expect(saringChat(daftar, '', 2)).toHaveLength(2)
    expect(saringChat(daftar, 'zzz')).toEqual([])
  })

  it('rujukan berisi judul dan id saja, tanpa isi percakapan', () => {
    expect(teksRujukanChat(daftar[0]!)).toBe('rujukan chat “Perbaiki login” (#1)')
  })
})

describe('entriChat', () => {
  it('dikelompokkan per jalur grup, chat tanpa grup jadi "Tanpa grup", status ikut', () => {
    const entri = entriChat(
      [chat(1, 'A', 'Kerjaan Kantor', 'butuh_kamu'), chat(2, 'B', '', 'beres')],
      ''
    )
    expect(entri.map((e) => [e.grup, e.nama, e.asal])).toEqual([
      ['Kerjaan Kantor', 'A', LABEL_STATUS.butuh_kamu],
      ['Tanpa grup', 'B', LABEL_STATUS.beres]
    ])
    expect(entri[0]!.sisip).toBe('rujukan chat “A” (#1)')
  })
})

describe('susunMention', () => {
  const bahan = {
    berkas: ['app/src/renderer/chat/PanelChat.tsx', 'catatan rilis.md'],
    subagent: [agen('code-reviewer', 'Tinjau diff'), agen('test-runner', 'Jalankan tes')],
    plugin: [p('engineering:debug', 'plugin', 'Sesi debug', 'engineering')],
    claude: true
  }

  it('bergrup Berkas · Subagent · Plugin dan memakai bentuk yang dikenal CLI', () => {
    const entri = susunMention(bahan, '')
    expect(entri.map((e) => [e.grup, e.nama])).toEqual([
      ['Berkas di folder kerja', 'PanelChat.tsx'],
      ['Berkas di folder kerja', 'catatan rilis.md'],
      ['Subagent', 'code-reviewer'],
      ['Subagent', 'test-runner'],
      ['Plugin', 'engineering:debug']
    ])
    // Berkas berspasi dikutip; subagent disebut namanya; plugin memakai bentuk `/plugin:nama`.
    expect(entri[1]!.sisip).toBe('@"catatan rilis.md"')
    expect(entri[2]!.sisip).toBe('@code-reviewer')
    expect(entri[4]!.sisip).toBe('/engineering:debug')
  })

  it('tanpa Claude CLI hanya grup Berkas yang tampil', () => {
    const entri = susunMention({ ...bahan, claude: false }, '')
    expect(entri.every((e) => e.grup === 'Berkas di folder kerja')).toBe(true)
    expect(entri).toHaveLength(2)
  })

  it('kueri menyaring tiap grup; grup tanpa hasil tidak muncul', () => {
    expect(susunMention(bahan, 'test').map((e) => e.nama)).toEqual(['test-runner'])
    expect(susunMention(bahan, 'debug').map((e) => e.nama)).toEqual(['engineering:debug'])
  })

  it('daftar kosong: tidak ada entri (tidak mengarang grup)', () => {
    expect(susunMention({ berkas: [], subagent: [], plugin: [], claude: true }, '')).toEqual([])
  })

  it('tanpa ketikan, berkas dibatasi 4 supaya Subagent dan Plugin tetap terlihat', () => {
    const berkas = ['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts', 'f.ts']
    const entri = susunMention({ ...bahan, berkas }, '')
    expect(entri.filter((e) => e.grup === 'Berkas di folder kerja')).toHaveLength(4)
    // Begitu user mengetik, batas berkas kembali lega.
    expect(
      susunMention({ ...bahan, berkas }, 't').filter((e) => e.grup === 'Berkas di folder kerja')
        .length
    ).toBeGreaterThan(0)
  })
})

describe('saringSubagent', () => {
  it('urutan: nama diawali kueri, nama memuat, lalu deskripsi', () => {
    const daftar = [
      agen('web-fetch', 'Ambil halaman'),
      agen('reviewer', 'Tinjau diff'),
      agen('a-review', '')
    ]
    expect(saringSubagent(daftar, 'rev').map((a) => a.nama)).toEqual(['reviewer', 'a-review'])
    expect(saringSubagent(daftar, 'halaman').map((a) => a.nama)).toEqual(['web-fetch'])
  })
})

describe('cuplik', () => {
  it('membiarkan teks pendek, memotong di batas kata lalu menambah elipsis', () => {
    expect(cuplik('pendek saja', 40)).toBe('pendek saja')
    const panjang =
      'Catch-all for any task that does not fit a more specific agent, dipakai kalau tidak ada nama agent yang cocok.'
    expect(cuplik(panjang, 40)).toBe('Catch-all for any task that does not…')
    expect(cuplik(panjang, 40).length).toBeLessThanOrEqual(41)
  })
})
