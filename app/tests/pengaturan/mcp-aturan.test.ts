/** Uji logika murni tab "Server MCP" (T-140): ringkasan, status, dan penyusunan isian. */
import { describe, expect, it } from 'vitest'
import type { McpServerTampil } from '../../src/shared/tipe'
import {
  drafBaru,
  drafDari,
  envKeDraf,
  labelCakupan,
  namaFolder,
  namaToolPendek,
  ringkasMcp,
  ringkasUjiMcp,
  statusMcp,
  susunDrafMcp,
  teksStatusMcp,
  toolTampil,
  uraiArgumen
} from '../../src/renderer/pengaturan/mcp-aturan'

function server(ubah: Partial<McpServerTampil> = {}): McpServerTampil {
  return {
    id: 1,
    nama: 'github',
    jenis: 'stdio',
    perintah: 'npx',
    argumen: ['-y', 'server-github'],
    url: null,
    env: [],
    folder_kerja: null,
    aktif: true,
    uji: null,
    dibuat: '2026-11-10 10:00:00',
    diubah: null,
    ...ubah
  }
}

const ujiOk = {
  ok: true,
  lama_ms: 412,
  protokol: '2025-06-18',
  alat: ['mcp__github__a', 'mcp__github__b'],
  pesan: null
}

describe('labelCakupan & namaFolder', () => {
  it('memakai nama folder terakhir atau "global"', () => {
    expect(labelCakupan(null)).toBe('global')
    expect(labelCakupan('  ')).toBe('global')
    expect(labelCakupan('D:\\Dev\\Claude\\Projects\\Oslera\\')).toBe('Oslera')
    expect(namaFolder('/home/u/kerja')).toBe('kerja')
  })
})

describe('ringkasMcp', () => {
  it('menampilkan jenis, jumlah tool (kalau sudah dites), dan cakupan', () => {
    expect(ringkasMcp(server())).toBe('stdio · global')
    expect(ringkasMcp(server({ uji: ujiOk }))).toBe('stdio · 2 tool · global')
    expect(ringkasMcp(server({ jenis: 'http', folder_kerja: 'D:/kerja/Oslera' }))).toBe(
      'HTTP · Oslera'
    )
  })
})

describe('statusMcp', () => {
  it('mati > gagal > siap > belum', () => {
    expect(statusMcp(server({ aktif: false }))).toBe('mati')
    expect(statusMcp(server())).toBe('belum')
    expect(statusMcp(server({ uji: ujiOk }))).toBe('siap')
    expect(statusMcp(server({ uji: { ...ujiOk, ok: false, pesan: 'x' } }))).toBe('gagal')
  })

  it('teks status siap ditampilkan', () => {
    expect(teksStatusMcp(server())).toBe('Belum dites')
    expect(teksStatusMcp(server({ uji: ujiOk }))).toBe('Tersambung')
    expect(teksStatusMcp(server({ uji: { ...ujiOk, ok: false } }))).toBe('Gagal dites')
    expect(teksStatusMcp(server({ aktif: false }))).toBe('Dimatikan')
  })
})

describe('draf', () => {
  it('drafBaru siap dipakai: stdio dengan npx dan global', () => {
    expect(drafBaru()).toMatchObject({
      id: null,
      nama: '',
      jenis: 'stdio',
      perintah: 'npx',
      folder_kerja: null,
      aktif: true
    })
  })

  it('drafDari menyalin isian server, rahasia tanpa nilai', () => {
    const draf = drafDari(
      server({
        env: [
          { kunci: 'LOG', nilai: 'warn', rahasia: false, ada_nilai: true },
          { kunci: 'TOKEN', nilai: null, rahasia: true, ada_nilai: true }
        ]
      })
    )
    expect(draf.nama).toBe('github')
    expect(draf.argumen).toBe('-y\nserver-github')
    expect(draf.env).toEqual([
      { kunci: 'LOG', nilai: 'warn', rahasia: false, ada: true },
      { kunci: 'TOKEN', nilai: '', rahasia: true, ada: true }
    ])
  })

  it('envKeDraf mengosongkan nilai rahasia', () => {
    expect(envKeDraf([{ kunci: 'TOKEN', nilai: null, rahasia: true, ada_nilai: false }])).toEqual([
      { kunci: 'TOKEN', nilai: '', rahasia: true, ada: false }
    ])
  })

  it('uraiArgumen membuang baris kosong', () => {
    expect(uraiArgumen(' -y \n\n@scope/server \n')).toEqual(['-y', '@scope/server'])
  })
})

describe('susunDrafMcp', () => {
  it('menolak nama tidak sah dan isian wajib yang kosong', () => {
    expect(susunDrafMcp({ ...drafBaru(), nama: 'Git Hub' })).toEqual({
      galat: expect.stringContaining('huruf kecil')
    })
    expect(susunDrafMcp({ ...drafBaru(), nama: 'srv', perintah: ' ' })).toEqual({
      galat: expect.stringContaining('butuh perintah')
    })
    expect(susunDrafMcp({ ...drafBaru(), nama: 'srv', jenis: 'http', url: '' })).toEqual({
      galat: expect.stringContaining('butuh URL')
    })
  })

  it('menyusun data kirim stdio: nama huruf kecil, argumen per baris, env rahasia kosong', () => {
    const hasil = susunDrafMcp({
      id: 3,
      nama: ' GitHub ',
      jenis: 'stdio',
      perintah: ' npx ',
      argumen: '-y\nserver-github\n',
      url: 'https://abaikan',
      env: [
        { kunci: 'LOG', nilai: ' warn ', rahasia: false, ada: false },
        { kunci: 'TOKEN', nilai: '', rahasia: true, ada: true },
        { kunci: '  ', nilai: 'buang', rahasia: false, ada: false }
      ],
      folder_kerja: 'D:/kerja',
      aktif: false
    })
    expect(hasil).toEqual({
      masuk: {
        id: 3,
        nama: 'github',
        jenis: 'stdio',
        perintah: 'npx',
        argumen: ['-y', 'server-github'],
        url: null,
        env: [
          { kunci: 'LOG', nilai: 'warn', rahasia: false },
          { kunci: 'TOKEN', nilai: null, rahasia: true }
        ],
        folder_kerja: 'D:/kerja',
        aktif: false
      }
    })
  })

  it('jenis http membuang perintah dan argumen', () => {
    const hasil = susunDrafMcp({
      ...drafBaru(),
      nama: 'remotesrv',
      jenis: 'http',
      url: ' https://mcp.contoh.com/mcp ',
      perintah: 'npx',
      argumen: '-y\nserver'
    })
    expect('masuk' in hasil && hasil.masuk).toMatchObject({
      jenis: 'http',
      perintah: null,
      argumen: [],
      url: 'https://mcp.contoh.com/mcp'
    })
  })
})

describe('hasil tes', () => {
  it('ringkasUjiMcp menyebut jumlah tool, waktu, dan protokol', () => {
    expect(ringkasUjiMcp(ujiOk)).toBe('2 tool · 0,41 dtk · protokol 2025-06-18')
    expect(ringkasUjiMcp({ ...ujiOk, ok: false, pesan: 'Server menolak' })).toBe('Server menolak')
    expect(ringkasUjiMcp({ ...ujiOk, ok: false, pesan: null })).toBe('Tes gagal.')
  })

  it('toolTampil memotong daftar panjang', () => {
    const banyak = { ...ujiOk, alat: Array.from({ length: 12 }, (_, i) => `mcp__s__t${i}`) }
    expect(toolTampil(banyak).tampil).toHaveLength(8)
    expect(toolTampil(banyak).sisa).toBe(4)
    expect(toolTampil(ujiOk).sisa).toBe(0)
  })

  it('namaToolPendek membuang awalan mcp__server__', () => {
    expect(namaToolPendek('mcp__github__create_issue')).toBe('create_issue')
    expect(namaToolPendek('namaAneh')).toBe('namaAneh')
  })
})
