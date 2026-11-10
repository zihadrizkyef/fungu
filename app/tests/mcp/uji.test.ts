/** Uji "Tes koneksi" server MCP (T-140): handshake stdio & HTTP, galat, dan SSE. */
import { EventEmitter } from 'node:events'
import { describe, expect, it } from 'vitest'
import { dariSse, ringkasGalat, ujiMcp, type ProsesUji } from '../../src/main/mcp/uji'

interface PesanRpc {
  id?: number
  method?: string
  params?: unknown
}

/** Proses palsu: menjawab JSON-RPC yang ditulis ke stdin lewat `jawab()`. */
class ProsesPalsu extends EventEmitter implements ProsesUji {
  tulisan: PesanRpc[] = []
  ditutup = false
  private keluarkan: (p: string) => void = () => {}

  constructor(private readonly jawab: (pesan: PesanRpc) => unknown) {
    super()
  }

  stdin = {
    write: (teks: string): boolean => {
      const pesan = JSON.parse(teks) as PesanRpc
      this.tulisan.push(pesan)
      const balasan = this.jawab(pesan)
      if (balasan !== undefined) {
        this.keluarkan(`${JSON.stringify(balasan)}\n`)
      }
      return true
    },
    end: (): void => {
      this.ditutup = true
    },
    on: (): unknown => this.stdin
  }

  stdout = {
    setEncoding: (): void => {},
    on: (_kejadian: 'data', fn: (p: string) => void): unknown => {
      this.keluarkan = fn
      return this
    }
  }

  stderr = {
    setEncoding: (): void => {},
    on: (): unknown => this
  }

  kill = (): boolean => true
}

function jawabanStandar(pesan: PesanRpc): unknown {
  if (pesan.method === 'initialize') {
    return { jsonrpc: '2.0', id: pesan.id, result: { protocolVersion: '2025-06-18' } }
  }
  if (pesan.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: pesan.id,
      result: { tools: [{ name: 'create_issue' }, { name: 'list_issues' }] }
    }
  }
  return undefined
}

const entriStdio = { command: 'npx', args: ['-y', 'server-uji'] }

describe('ujiMcp · stdio', () => {
  it('menyapa initialize lalu mengambil daftar tool dengan awalan nama server', async () => {
    const proses = new ProsesPalsu(jawabanStandar)
    const hasil = await ujiMcp({
      nama: 'github',
      entri: entriStdio,
      spawnFn: () => proses
    })
    expect(hasil.ok).toBe(true)
    expect(hasil.protokol).toBe('2025-06-18')
    expect(hasil.alat).toEqual(['mcp__github__create_issue', 'mcp__github__list_issues'])
    expect(proses.tulisan.map((p) => p.method)).toEqual([
      'initialize',
      'notifications/initialized',
      'tools/list'
    ])
    // Versi protokol yang kita iklankan ikut terkirim di initialize.
    expect((proses.tulisan[0].params as { protocolVersion: string }).protocolVersion).toBe(
      '2025-06-18'
    )
  })

  it('mengikuti nextCursor sampai daftar tool habis', async () => {
    let halaman = 0
    const proses = new ProsesPalsu((pesan) => {
      if (pesan.method === 'initialize') return jawabanStandar(pesan)
      if (pesan.method !== 'tools/list') return undefined
      halaman++
      return halaman === 1
        ? { jsonrpc: '2.0', id: pesan.id, result: { tools: [{ name: 'satu' }], nextCursor: 'x' } }
        : { jsonrpc: '2.0', id: pesan.id, result: { tools: [{ name: 'dua' }] } }
    })
    const hasil = await ujiMcp({ nama: 'srv', entri: entriStdio, spawnFn: () => proses })
    expect(hasil.alat).toEqual(['mcp__srv__satu', 'mcp__srv__dua'])
    expect(halaman).toBe(2)
  })

  it('melaporkan penolakan server apa adanya', async () => {
    const proses = new ProsesPalsu((pesan) =>
      pesan.method === 'initialize'
        ? { jsonrpc: '2.0', id: pesan.id, error: { message: 'butuh token' } }
        : undefined
    )
    const hasil = await ujiMcp({ nama: 'srv', entri: entriStdio, spawnFn: () => proses })
    expect(hasil.ok).toBe(false)
    expect(hasil.pesan).toContain('butuh token')
  })

  it('gagal jelas bila server langsung berhenti', async () => {
    const proses = new ProsesPalsu(() => undefined)
    const janji = ujiMcp({
      nama: 'srv',
      entri: entriStdio,
      spawnFn: () => {
        setTimeout(() => proses.emit('close', 1), 0)
        return proses
      }
    })
    const hasil = await janji
    expect(hasil.ok).toBe(false)
    expect(hasil.pesan).toContain('Server berhenti')
  })

  it('gagal jelas bila spawn sendiri galat', async () => {
    const proses = new ProsesPalsu(() => undefined)
    const hasil = await ujiMcp({
      nama: 'srv',
      entri: entriStdio,
      spawnFn: () => {
        setTimeout(() => proses.emit('error', new Error('npx tidak ditemukan')), 0)
        return proses
      }
    })
    expect(hasil.ok).toBe(false)
    expect(hasil.pesan).toContain('npx tidak ditemukan')
  })
})

describe('ujiMcp · http', () => {
  function fetchPalsu(
    balas: (id: number, method: string) => { jenis: string; isi: string; sesi?: string },
    catat: { panggilan: { url: string; kepala: Record<string, string> }[] } = { panggilan: [] }
  ): typeof fetch {
    return (async (url: string | URL | Request, inis?: RequestInit) => {
      const kepala = (inis?.headers ?? {}) as Record<string, string>
      catat.panggilan.push({ url: String(url), kepala })
      const badan = JSON.parse(String(inis?.body ?? '{}')) as PesanRpc
      if (badan.id === undefined) {
        return new Response('', { status: 202 })
      }
      const hasil = balas(badan.id, badan.method ?? '')
      const kepalaBalas: Record<string, string> = { 'content-type': hasil.jenis }
      if (hasil.sesi) kepalaBalas['mcp-session-id'] = hasil.sesi
      return new Response(hasil.isi, { status: 200, headers: kepalaBalas })
    }) as unknown as typeof fetch
  }

  const entriHttp = { type: 'http' as const, url: 'https://mcp.contoh.com/mcp' }

  it('menerima jawaban JSON biasa dan memakai ulang session id', async () => {
    const catat = { panggilan: [] as { url: string; kepala: Record<string, string> }[] }
    const fetchFn = fetchPalsu((id, method) => {
      if (method === 'initialize') {
        return {
          jenis: 'application/json',
          isi: JSON.stringify({ jsonrpc: '2.0', id, result: { protocolVersion: '2024-11-05' } }),
          sesi: 'sesi-1'
        }
      }
      return {
        jenis: 'application/json',
        isi: JSON.stringify({ jsonrpc: '2.0', id, result: { tools: [{ name: 'cari' }] } })
      }
    }, catat)
    const hasil = await ujiMcp({ nama: 'srv', entri: entriHttp, fetchFn })
    expect(hasil.ok).toBe(true)
    expect(hasil.protokol).toBe('2024-11-05')
    expect(hasil.alat).toEqual(['mcp__srv__cari'])
    // Panggilan pertama tanpa sesi, sisanya membawa sesi yang dikembalikan server.
    expect(catat.panggilan[0].kepala['mcp-session-id']).toBeUndefined()
    expect(catat.panggilan[1].kepala['mcp-session-id']).toBe('sesi-1')
    expect(catat.panggilan[2].kepala['mcp-session-id']).toBe('sesi-1')
  })

  it('membaca jawaban SSE', async () => {
    const fetchFn = fetchPalsu((id, method) =>
      method === 'initialize'
        ? {
            jenis: 'text/event-stream',
            isi: `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id, result: { protocolVersion: '2025-03-26' } })}\n\n`
          }
        : {
            jenis: 'text/event-stream',
            isi: `data: {"jsonrpc":"2.0","method":"notifications/message"}\n\ndata: ${JSON.stringify({ jsonrpc: '2.0', id, result: { tools: [{ name: 'x' }] } })}\n\n`
          }
    )
    const hasil = await ujiMcp({ nama: 'srv', entri: entriHttp, fetchFn })
    expect(hasil.ok).toBe(true)
    expect(hasil.protokol).toBe('2025-03-26')
    expect(hasil.alat).toEqual(['mcp__srv__x'])
  })

  it('menerjemahkan status HTTP gagal jadi pesan', async () => {
    const fetchFn = (async () =>
      new Response('{"error":"tidak diizinkan"}', { status: 401 })) as unknown as typeof fetch
    const hasil = await ujiMcp({ nama: 'srv', entri: entriHttp, fetchFn })
    expect(hasil.ok).toBe(false)
    expect(hasil.pesan).toContain('HTTP 401')
  })
})

describe('dariSse', () => {
  it('mengambil pesan dengan id yang dicari dan mengabaikan baris lain', () => {
    const isi = [
      ': komentar',
      'event: message',
      'data: {"jsonrpc":"2.0","method":"notifications/progress"}',
      'data: {"jsonrpc":"2.0","id":3,"result":{"ok":true}}',
      'data: [DONE]'
    ].join('\n')
    expect(dariSse(isi, 3)?.result).toEqual({ ok: true })
    expect(dariSse(isi, 9)).toBeNull()
  })
})

describe('ringkasGalat', () => {
  it('mengambil tiga baris terakhir stderr', () => {
    expect(ringkasGalat('a\n\nb\nc\nd\n')).toBe('b · c · d')
    expect(ringkasGalat('   ')).toBe('')
  })
})
