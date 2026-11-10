/** Uji pembacaan server MCP yang sudah dipasang lewat CLI (T-140): read-only, tanpa duplikat. */
import { describe, expect, it } from 'vitest'
import { ringkasServerCli, isianMentahServerCli, serverDariCli } from '../../src/main/mcp/dari-cli'

const berkas = (isi: unknown): string => JSON.stringify(isi)

describe('ringkasServerCli', () => {
  it('mengenali stdio, http, dan bentuk asing', () => {
    expect(ringkasServerCli({ command: 'npx', args: ['-y', 'server'] })).toEqual({
      jenis: 'stdio',
      ringkas: 'npx -y server'
    })
    expect(ringkasServerCli({ type: 'http', url: 'https://x/mcp' })).toEqual({
      jenis: 'http',
      ringkas: 'https://x/mcp'
    })
    expect(ringkasServerCli({}).jenis).toBe('lain')
    expect(ringkasServerCli(null).ringkas).toBe('')
  })
})

describe('serverDariCli', () => {
  it('menggabungkan ~/.claude.json (global + proyek) dan .mcp.json folder kerja', () => {
    const isi: Record<string, string> = {
      'C:/Users/u/.claude.json': berkas({
        mcpServers: { linear: { command: 'npx', args: ['linear-mcp'] } },
        projects: {
          'D:/kerja': { mcpServers: { figma: { command: 'npx', args: ['figma'] } } }
        }
      }),
      'D:/kerja/.mcp.json': berkas({
        mcpServers: {
          filesystem: { command: 'npx', args: ['fs', 'D:/kerja'] },
          // Nama sama dengan berkas global: tidak boleh muncul dua kali.
          linear: { command: 'npx', args: ['linear-lokal'] }
        }
      })
    }
    const hasil = serverDariCli({
      home: 'C:/Users/u',
      folderKerja: 'D:/kerja',
      bacaBerkas: (jalur) => isi[jalur.replace(/\\/g, '/')] ?? null
    })
    expect(hasil.map((s) => s.nama)).toEqual(['figma', 'filesystem', 'linear'])
    expect(hasil.find((s) => s.nama === 'linear')?.sumber).toBe('~/.claude.json')
    expect(hasil.find((s) => s.nama === 'filesystem')?.sumber).toBe('.mcp.json proyek')
  })

  it('aman saat berkas tidak ada atau rusak', () => {
    expect(serverDariCli({ home: 'C:/tidak-ada', bacaBerkas: () => null })).toEqual([])
    expect(serverDariCli({ home: 'C:/u', bacaBerkas: () => '{bukan json' })).toEqual([])
  })

  it('hanya berkas global saat folder kerja tidak diketahui', () => {
    const hasil = serverDariCli({
      home: 'C:/u',
      bacaBerkas: (jalur) =>
        jalur.replace(/\\/g, '/') === 'C:/u/.claude.json'
          ? berkas({ mcpServers: { linear: { command: 'npx' } } })
          : null
    })
    expect(hasil).toHaveLength(1)
  })
})

describe('isian server CLI (T-168)', () => {
  const duaBerkas = (): ((jalur: string) => string | null) => {
    const isi: Record<string, string> = {
      'C:/u/.claude.json': berkas({
        mcpServers: {
          github: {
            command: 'npx',
            args: ['-y', '@modelcontextprotocol/server-github'],
            env: { GITHUB_TOKEN: 'ghp_rahasia', LOG_LEVEL: 'warn' }
          },
          linear: { type: 'http', url: 'https://mcp.linear.app/mcp' }
        }
      })
    }
    return (jalur) => isi[jalur.replace(/\\/g, '/')] ?? null
  }

  it('membawa perintah, argumen, url, dan env — nilai rahasia disamarkan', () => {
    const daftar = serverDariCli({ home: 'C:/u', bacaBerkas: duaBerkas() })
    const github = daftar.find((s) => s.nama === 'github')
    expect(github?.isian).toEqual({
      jenis: 'stdio',
      perintah: 'npx',
      argumen: ['-y', '@modelcontextprotocol/server-github'],
      url: null,
      env: [
        { kunci: 'GITHUB_TOKEN', nilai: null, rahasia: true },
        { kunci: 'LOG_LEVEL', nilai: 'warn', rahasia: false }
      ]
    })
    expect(JSON.stringify(github?.isian)).not.toContain('ghp_rahasia')

    const linear = daftar.find((s) => s.nama === 'linear')
    expect(linear?.isian).toMatchObject({
      jenis: 'http',
      url: 'https://mcp.linear.app/mcp',
      env: []
    })
  })

  it('header http juga ditandai rahasia tanpa nilainya', () => {
    const hasil = serverDariCli({
      home: 'C:/u',
      bacaBerkas: (jalur) =>
        jalur.replace(/\\/g, '/') === 'C:/u/.claude.json'
          ? berkas({
              mcpServers: {
                jauh: {
                  type: 'http',
                  url: 'https://a/mcp',
                  headers: { Authorization: 'Bearer abc' }
                }
              }
            })
          : null
    })
    expect(hasil[0].isian.env).toEqual([{ kunci: 'Authorization', nilai: null, rahasia: true }])
    expect(hasil[0].isian).toMatchObject({ jenis: 'http', perintah: null, argumen: [] })
  })

  it('isianMentahServerCli memberi nilai asli, termasuk rahasia (khusus main)', () => {
    const mentah = isianMentahServerCli('GitHub', { home: 'C:/u', bacaBerkas: duaBerkas() })
    expect(mentah).toMatchObject({ nama: 'github', sumber: '~/.claude.json', jenis: 'stdio' })
    expect(mentah?.env).toEqual([
      { kunci: 'GITHUB_TOKEN', nilai: 'ghp_rahasia', rahasia: true },
      { kunci: 'LOG_LEVEL', nilai: 'warn', rahasia: false }
    ])
    expect(isianMentahServerCli('tidak-ada', { home: 'C:/u', bacaBerkas: duaBerkas() })).toBeNull()
  })
})
