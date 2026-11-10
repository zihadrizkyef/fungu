/**
 * Uji jalur MCP sampai ke proses `claude` (T-140): config disusun dari folder kerja chat,
 * lalu diteruskan sebagai `--mcp-config`. Pakai pabrik bawaan dengan spawn palsu.
 */
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FungsiSpawn } from '../../src/main/agent/claude/adapter'
import { PengelolaSesi, pasangPenyusunMcp } from '../../src/main/agent/pengelola-sesi'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

class ProsesPalsu extends EventEmitter {
  pid = 1
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
}

let chat: number
let argumen: string[][]
let folderDiminta: (string | null)[] = []

const spawnPalsu: FungsiSpawn = (_perintah, args) => {
  argumen.push(args)
  return new ProsesPalsu() as unknown as ReturnType<FungsiSpawn>
}

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  chat = nodeRepo.buatNode({ jenis: 'chat', nama: 'Kerja' }).id
  sesiRepo.buatSesi({ node_id: chat, provider_id: 1 })
  argumen = []
  folderDiminta = []
})

afterEach(() => {
  // Jangan biarkan penyusun dari test ini menular ke test lain.
  pasangPenyusunMcp(() => null)
  tutupDb()
})

describe('server MCP sampai ke proses claude', () => {
  it('menyusun config untuk folder kerja chat lalu mengirim --mcp-config', () => {
    const config = '{"mcpServers":{"github":{"command":"npx","args":["-y","server-github"]}}}'
    pasangPenyusunMcp((folder) => {
      folderDiminta.push(folder)
      return config
    })
    const m = new PengelolaSesi()
    m.kirim(chat, 'halo', { folderKerja: 'D:/kerja', spawnFn: spawnPalsu })

    expect(folderDiminta).toEqual(['D:/kerja'])
    expect(argumen[0]).toEqual(expect.arrayContaining(['--mcp-config', config]))
    // Server milik user sendiri tidak boleh dimatikan oleh kita.
    expect(argumen[0]).not.toContain('--strict-mcp-config')
  })

  it('tanpa server yang berlaku, flag tidak dikirim sama sekali', () => {
    pasangPenyusunMcp(() => null)
    const m = new PengelolaSesi()
    m.kirim(chat, 'halo', { spawnFn: spawnPalsu })
    expect(argumen[0]).not.toContain('--mcp-config')
  })

  it('chat tanpa folder kerja tetap bertanya dengan null', () => {
    pasangPenyusunMcp((folder) => {
      folderDiminta.push(folder)
      return null
    })
    const m = new PengelolaSesi()
    m.kirim(chat, 'halo', { spawnFn: spawnPalsu })
    expect(folderDiminta).toEqual([null])
  })
})
