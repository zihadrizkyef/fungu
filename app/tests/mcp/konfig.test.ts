/** Uji penyusun `--mcp-config` (T-140): nama, cakupan folder, env rahasia, dan bentuk JSON-nya. */
import { describe, expect, it } from 'vitest'
import type { McpServer } from '../../src/shared/tipe'
import {
  argumenConfigMcp,
  berlakuUntukMcp,
  entriMcp,
  kunciFolderMcp,
  namaSudahDipakai,
  pesanNamaMcp,
  susunConfigMcp
} from '../../src/main/mcp/konfig'

function server(ubah: Partial<McpServer> = {}): McpServer {
  return {
    id: 1,
    nama: 'github',
    jenis: 'stdio',
    perintah: 'npx',
    argumen: ['-y', '@modelcontextprotocol/server-github'],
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

describe('pesanNamaMcp', () => {
  it('menerima nama yang aman dan menolak yang tidak', () => {
    expect(pesanNamaMcp('github')).toBeNull()
    expect(pesanNamaMcp('postgres_kerja-2')).toBeNull()
    expect(pesanNamaMcp('')).toContain('belum diisi')
    expect(pesanNamaMcp('Git Hub')).not.toBeNull()
    expect(pesanNamaMcp('a'.repeat(42))).not.toBeNull()
    expect(pesanNamaMcp('-awal')).not.toBeNull()
  })
})

describe('namaSudahDipakai', () => {
  const daftar = [
    { nama: 'GitHub', id: 1 },
    { nama: 'postgres', id: 2 }
  ]
  it('membandingkan tanpa peduli huruf besar/kecil dan mengabaikan diri sendiri', () => {
    expect(namaSudahDipakai('github', daftar, null)).toBe(true)
    expect(namaSudahDipakai('github', daftar, 1)).toBe(false)
    expect(namaSudahDipakai('figma', daftar, null)).toBe(false)
  })
})

describe('berlakuUntukMcp', () => {
  it('server global selalu ikut, server folder hanya di folder yang sama', () => {
    expect(berlakuUntukMcp({ aktif: true, folder_kerja: null }, null)).toBe(true)
    expect(berlakuUntukMcp({ aktif: true, folder_kerja: null }, 'D:/kerja')).toBe(true)
    expect(berlakuUntukMcp({ aktif: true, folder_kerja: 'D:/kerja' }, 'D:/kerja')).toBe(true)
    expect(berlakuUntukMcp({ aktif: true, folder_kerja: 'D:/kerja' }, 'D:/lain')).toBe(false)
    expect(berlakuUntukMcp({ aktif: true, folder_kerja: 'D:/kerja' }, null)).toBe(false)
    expect(berlakuUntukMcp({ aktif: false, folder_kerja: null }, null)).toBe(false)
  })

  it('membandingkan folder tanpa peduli slash dan huruf besar/kecil', () => {
    expect(kunciFolderMcp('D:\\Dev\\Kerja\\')).toBe(kunciFolderMcp('d:/dev/kerja'))
    expect(berlakuUntukMcp({ aktif: true, folder_kerja: 'D:\\Dev\\Kerja' }, 'D:/dev/kerja/')).toBe(
      process.platform === 'win32'
    )
  })
})

describe('entriMcp', () => {
  it('menyusun entri stdio dengan argumen dan env biasa', () => {
    const hasil = entriMcp(server({ env: [{ kunci: 'LOG_LEVEL', nilai: 'warn' }] }), () => null)
    expect(hasil?.entri).toEqual({
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-github'],
      env: { LOG_LEVEL: 'warn' }
    })
    expect(hasil?.hilang).toEqual([])
  })

  it('mengambil nilai rahasia dari simpanan dan melaporkan yang belum ada', () => {
    const s = server({
      env: [
        { kunci: 'GITHUB_TOKEN', nilai: null, ref: 'fungu/mcp/1/GITHUB_TOKEN' },
        { kunci: 'KOSONG', nilai: null, ref: 'fungu/mcp/1/KOSONG' }
      ]
    })
    const hasil = entriMcp(s, (ref) => (ref.endsWith('GITHUB_TOKEN') ? 'ghp_rahasia' : null))
    expect(hasil?.entri).toEqual({
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-github'],
      env: { GITHUB_TOKEN: 'ghp_rahasia' }
    })
    expect(hasil?.hilang).toEqual(['KOSONG'])
  })

  it('entri http membawa tipe, url, dan header dari env', () => {
    const hasil = entriMcp(
      server({
        jenis: 'http',
        perintah: null,
        argumen: [],
        url: 'https://mcp.contoh.com/mcp',
        env: [{ kunci: 'Authorization', nilai: null, ref: 'fungu/mcp/1/Authorization' }]
      }),
      () => 'Bearer abc'
    )
    expect(hasil?.entri).toEqual({
      type: 'http',
      url: 'https://mcp.contoh.com/mcp',
      headers: { Authorization: 'Bearer abc' }
    })
  })

  it('entri http tanpa env tidak membawa header kosong', () => {
    const hasil = entriMcp(
      server({ jenis: 'http', perintah: null, argumen: [], url: 'https://mcp.contoh.com/mcp' }),
      () => null
    )
    expect(hasil?.entri).toEqual({ type: 'http', url: 'https://mcp.contoh.com/mcp' })
  })

  it('mengembalikan null bila isian wajib kosong', () => {
    expect(entriMcp(server({ perintah: '  ' }), () => null)).toBeNull()
    expect(entriMcp(server({ jenis: 'http', url: null }), () => null)).toBeNull()
  })
})

describe('susunConfigMcp', () => {
  it('menggabungkan server yang berlaku saja dan menghasilkan JSON mcpServers', () => {
    const hasil = susunConfigMcp(
      [
        server({ id: 1, nama: 'github' }),
        server({
          id: 2,
          nama: 'postgres',
          jenis: 'http',
          perintah: null,
          argumen: [],
          url: 'https://db/mcp'
        }),
        server({ id: 3, nama: 'lain', folder_kerja: 'D:/proyek-lain' }),
        server({ id: 4, nama: 'mati', aktif: false })
      ],
      () => null,
      'D:/kerja'
    )
    expect(hasil.json).not.toBeNull()
    expect(JSON.parse(hasil.json!)).toEqual({
      mcpServers: {
        github: {
          command: 'npx',
          args: ['-y', '@modelcontextprotocol/server-github']
        },
        postgres: { type: 'http', url: 'https://db/mcp' }
      }
    })
    expect(hasil.dipakai).toEqual(['github', 'postgres'])
  })

  it('null bila tidak ada satu pun server yang berlaku', () => {
    expect(susunConfigMcp([], () => null, null)).toEqual({ json: null, hilang: [], dipakai: [] })
    expect(susunConfigMcp([server({ aktif: false })], () => null, null).json).toBeNull()
    expect(susunConfigMcp([server({ perintah: '' })], () => null, null).json).toBeNull()
  })

  it('argumenConfigMcp tidak menambah apa pun saat config null', () => {
    expect(argumenConfigMcp(null)).toEqual([])
    expect(argumenConfigMcp('{"mcpServers":{}}')).toEqual(['--mcp-config', '{"mcpServers":{}}'])
  })
})
