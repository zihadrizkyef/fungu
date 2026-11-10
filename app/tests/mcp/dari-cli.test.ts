/** Uji pembacaan server MCP yang sudah dipasang lewat CLI (T-140): read-only, tanpa duplikat. */
import { describe, expect, it } from 'vitest'
import { ringkasServerCli, serverDariCli } from '../../src/main/mcp/dari-cli'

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
