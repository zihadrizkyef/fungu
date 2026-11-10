/** Uji jalur cepat tempel server MCP (T-168): JSON dari README dan satu baris perintah. */
import { describe, expect, it } from 'vitest'
import {
  kunciRahasia,
  namaDariPaket,
  namaUnikMcp,
  pecahBarisPerintah,
  sanitasiNamaMcp,
  tebakJenisTempel,
  uraiTempelJson,
  uraiTempelPerintah
} from '../../src/renderer/pengaturan/mcp-tempel'

const CONTOH = `{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_abc", "LOG_LEVEL": "warn" }
    },
    "postgres-kerja": {
      "type": "http",
      "url": "https://mcp.contoh.com/mcp",
      "headers": { "Authorization": "Bearer rahasia" }
    }
  }
}`

describe('uraiTempelJson', () => {
  it('membaca bentuk mcpServers berisi banyak server', () => {
    const hasil = uraiTempelJson(CONTOH)
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server).toHaveLength(2)

    const [github, postgres] = hasil.server
    expect(github).toMatchObject({
      nama: 'github',
      jenis: 'stdio',
      perintah: 'npx',
      argumen: ['-y', '@modelcontextprotocol/server-github']
    })
    expect(postgres).toMatchObject({
      nama: 'postgres-kerja',
      jenis: 'http',
      url: 'https://mcp.contoh.com/mcp'
    })
    expect(postgres.env).toEqual([
      { kunci: 'Authorization', nilai: 'Bearer rahasia', rahasia: true }
    ])
  })

  it('menandai kunci yang mirip rahasia, sisanya nilai biasa', () => {
    const hasil = uraiTempelJson(CONTOH)
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server[0].env).toEqual([
      { kunci: 'GITHUB_PERSONAL_ACCESS_TOKEN', nilai: 'ghp_abc', rahasia: true },
      { kunci: 'LOG_LEVEL', nilai: 'warn', rahasia: false }
    ])
  })

  it('menerima objek server tunggal tanpa pembungkus mcpServers', () => {
    const hasil = uraiTempelJson('{ "sentry": { "command": "npx", "args": ["-y", "sentry-mcp"] } }')
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server).toHaveLength(1)
    expect(hasil.server[0].nama).toBe('sentry')
    expect(hasil.server[0].argumen).toEqual(['-y', 'sentry-mcp'])
  })

  it('membungkus potongan README yang tidak punya kurung kurawal terluar', () => {
    const hasil = uraiTempelJson('"figma": { "command": "npx", "args": ["-y", "figma-mcp"] }')
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server[0]).toMatchObject({ nama: 'figma', perintah: 'npx' })
  })

  it('membaca blok JSON yang dikelilingi kalimat dokumentasi', () => {
    const hasil = uraiTempelJson(
      'Tambahkan ini ke config:\n```json\n{ "mcpServers": { "fs": { "command": "npx" } } }\n```\nSelesai.'
    )
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server[0]).toMatchObject({ nama: 'fs', perintah: 'npx' })
  })

  it('memperlakukan type sse sebagai HTTP dan memberi catatan', () => {
    const hasil = uraiTempelJson(
      '{ "mcpServers": { "linear": { "type": "sse", "url": "https://mcp.linear.app/sse" } } }'
    )
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server[0].jenis).toBe('http')
    expect(hasil.server[0].catatan.join(' ')).toContain('sse')
  })

  it('memberi akhiran nama kalau dua entri memakai nama yang sama', () => {
    const hasil = uraiTempelJson(
      '{ "mcpServers": { "GitHub": { "command": "npx" }, "github": { "command": "uvx" } } }'
    )
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server.map((s) => s.nama)).toEqual(['github', 'github-2'])
  })

  it('menolak tempelan kosong, rusak, dan server tanpa nama', () => {
    expect(uraiTempelJson('   ')).toEqual({ galat: 'Belum ada yang ditempel.' })
    expect('galat' in uraiTempelJson('halo dunia')).toBe(true)
    const tanpaNama = uraiTempelJson('{ "command": "npx", "args": ["-y", "satu"] }')
    expect('galat' in tanpaNama).toBe(true)
    if ('galat' in tanpaNama) expect(tanpaNama.galat).toContain('tanpa nama')
  })

  it('melewati entri yang tidak punya command maupun url', () => {
    const hasil = uraiTempelJson(
      '{ "mcpServers": { "kosong": { "catatan": "x" }, "ok": { "url": "https://a/mcp" } } }'
    )
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server.map((s) => s.nama)).toEqual(['ok'])
    expect(hasil.server[0].catatan.join(' ')).toContain('dilewati')
  })
})

describe('uraiTempelPerintah', () => {
  it('membaca npx dengan nama paket sebagai nama server', () => {
    const hasil = uraiTempelPerintah('npx -y @modelcontextprotocol/server-github')
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server).toMatchObject({
      nama: 'github',
      jenis: 'stdio',
      perintah: 'npx',
      argumen: ['-y', '@modelcontextprotocol/server-github'],
      url: ''
    })
  })

  it('membaca uvx dan node path/berkas.js', () => {
    const uvx = uraiTempelPerintah('uvx mcp-server-git')
    if ('galat' in uvx) throw new Error(uvx.galat)
    expect(uvx.server).toMatchObject({ nama: 'git', perintah: 'uvx', argumen: ['mcp-server-git'] })

    const node = uraiTempelPerintah('node "D:/tools/figma-mcp.js"')
    if ('galat' in node) throw new Error(node.galat)
    expect(node.server).toMatchObject({
      nama: 'figma',
      perintah: 'node',
      argumen: ['D:/tools/figma-mcp.js']
    })
  })

  it('membaca `claude mcp add` dengan -e, --transport http, dan pemisah --', () => {
    const stdio = uraiTempelPerintah(
      'claude mcp add github -e GITHUB_TOKEN=abc -e LOG=info -- npx -y @modelcontextprotocol/server-github'
    )
    if ('galat' in stdio) throw new Error(stdio.galat)
    expect(stdio.server).toMatchObject({
      nama: 'github',
      jenis: 'stdio',
      perintah: 'npx',
      argumen: ['-y', '@modelcontextprotocol/server-github']
    })
    expect(stdio.server.env).toEqual([
      { kunci: 'GITHUB_TOKEN', nilai: 'abc', rahasia: true },
      { kunci: 'LOG', nilai: 'info', rahasia: false }
    ])

    const http = uraiTempelPerintah(
      'claude mcp add -s user linear --transport http https://mcp.linear.app/mcp'
    )
    if ('galat' in http) throw new Error(http.galat)
    expect(http.server).toMatchObject({
      nama: 'linear',
      jenis: 'http',
      url: 'https://mcp.linear.app/mcp',
      perintah: ''
    })
  })

  it('menganggap --transport sse sebagai HTTP dengan catatan', () => {
    const hasil = uraiTempelPerintah('claude mcp add linear --transport sse https://l.app/sse')
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server.jenis).toBe('http')
    expect(hasil.server.catatan.join(' ')).toContain('sse')
  })

  it('merapikan nama yang tidak sah dan memberi catatan', () => {
    const hasil = uraiTempelPerintah('claude mcp add "GitHub Server" npx -y github-mcp')
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.server.nama).toBe('github-server')
    expect(hasil.server.catatan.join(' ')).toContain('dirapikan')
  })

  it('menolak baris kosong, claude mcp yang belum didukung, dan add tanpa perintah', () => {
    expect(uraiTempelPerintah('  ')).toEqual({ galat: 'Belum ada perintah yang ditempel.' })
    expect('galat' in uraiTempelPerintah('claude mcp remove github')).toBe(true)
    expect('galat' in uraiTempelPerintah('claude mcp add github')).toBe(true)
  })
})

describe('pembantu nama', () => {
  it('mengenali kunci mirip rahasia', () => {
    expect(kunciRahasia('GITHUB_TOKEN')).toBe(true)
    expect(kunciRahasia('X-Api-Key')).toBe(true)
    expect(kunciRahasia('Authorization')).toBe(true)
    expect(kunciRahasia('DATABASE_PASSWORD')).toBe(true)
    expect(kunciRahasia('LOG_LEVEL')).toBe(false)
    expect(kunciRahasia('PATH')).toBe(false)
  })

  it('menyusun nama dari paket dan berkas', () => {
    expect(namaDariPaket('@modelcontextprotocol/server-github')).toBe('github')
    expect(namaDariPaket('mcp-server-git')).toBe('git')
    expect(namaDariPaket('C:/tools/server-filesystem.js')).toBe('filesystem')
    expect(namaDariPaket('figma')).toBe('figma')
  })

  it('membatasi nama ke POLA_NAMA_MCP dan memberi akhiran saat bentrok', () => {
    expect(sanitasiNamaMcp('  GitHub Server!! ')).toBe('github-server')
    expect(sanitasiNamaMcp('***')).toBe('server')
    expect(sanitasiNamaMcp('a'.repeat(60))).toHaveLength(41)

    expect(namaUnikMcp('github', [])).toBe('github')
    expect(namaUnikMcp('github', ['GitHub'])).toBe('github-2')
    expect(namaUnikMcp('github', ['github', 'github-2'])).toBe('github-3')
    const panjang = namaUnikMcp('a'.repeat(41), ['a'.repeat(41)])
    expect(panjang.length).toBeLessThanOrEqual(41)
    expect(panjang.endsWith('-2')).toBe(true)
  })
})

describe('pembantu tempelan', () => {
  it('memecah baris perintah dengan tanda kutip', () => {
    expect(pecahBarisPerintah('npx -y "paket satu" \'dua\'\n-tiga')).toEqual([
      'npx',
      '-y',
      'paket satu',
      'dua',
      '-tiga'
    ])
  })

  it('menebak jenis tempelan', () => {
    expect(tebakJenisTempel('')).toBe('kosong')
    expect(tebakJenisTempel('{ "mcpServers": {} }')).toBe('json')
    expect(tebakJenisTempel('"github": { "command": "npx" }')).toBe('json')
    expect(tebakJenisTempel('npx -y server-github')).toBe('perintah')
  })
})
