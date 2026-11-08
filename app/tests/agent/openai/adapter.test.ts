/** Uji loop `openai_compat` dengan gateway palsu: teks bertahap, tool, dan izin. */
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AdapterOpenaiCompat, type OpsiOpenai } from '../../../src/main/agent/openai/adapter'
import { bukaDb, tutupDb } from '../../../src/main/db/koneksi'
import { daftarEvent } from '../../../src/main/db/event-repo'
import * as nodeRepo from '../../../src/main/db/node-repo'
import { ambilSesi, buatSesi } from '../../../src/main/db/sesi-repo'
import { jawabIzin, permintaanMenunggu } from '../../../src/main/agent/izin'

/** Satu jawaban palsu: daftar payload SSE yang dikirim berurutan. */
const sse = (payload: unknown[]): string =>
  payload.map((p) => `data: ${typeof p === 'string' ? p : JSON.stringify(p)}\n\n`).join('')

const respons = (isi: string): Response =>
  ({
    ok: true,
    status: 200,
    body: (async function* () {
      yield new TextEncoder().encode(isi)
    })(),
    text: async () => ''
  }) as unknown as Response

/** `fetch` palsu: tiap panggilan mengambil satu skrip jawaban. */
function fetchPalsu(skrip: string[], tercatat: unknown[] = []): typeof fetch {
  return (async (_url: string, init: RequestInit) => {
    tercatat.push(JSON.parse(String(init.body)))
    const isi = skrip.shift()
    if (isi === undefined) throw new Error('gateway dipanggil lebih dari yang disiapkan')
    return respons(isi)
  }) as unknown as typeof fetch
}

const deltaTeks = (teks: string) => ({ choices: [{ delta: { content: teks } }] })
const deltaTool = (index: number, id: string | null, nama: string | null, argumen: string) => ({
  choices: [
    {
      delta: {
        tool_calls: [
          {
            index,
            ...(id ? { id } : {}),
            function: { ...(nama ? { name: nama } : {}), arguments: argumen }
          }
        ]
      }
    }
  ]
})
const selesai = { choices: [{ delta: {}, finish_reason: 'stop' }] }

let node: number
let folder: string
let tercatat: unknown[]

const buat = (skrip: string[], opsi: Partial<OpsiOpenai> = {}) =>
  new AdapterOpenaiCompat({
    nodeId: node,
    pesan: 'halo',
    baseUrl: 'https://gateway.test/v1',
    model: 'glm-4.6',
    kunci: 'sk-uji',
    folderKerja: folder,
    fetchFn: fetchPalsu(skrip, tercatat),
    ...opsi
  })

const jenis = () => daftarEvent(node).map((e) => e.jenis)

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare(
    "INSERT INTO provider (nama, jenis, base_url) VALUES ('GW', 'openai_compat', 'https://gateway.test/v1')"
  ).run()
  node = nodeRepo.buatNode({ jenis: 'chat', nama: 'c' }).id
  buatSesi({ node_id: node, provider_id: 1, model: 'glm-4.6' })
  folder = mkdtempSync(join(tmpdir(), 'fungu-openai-'))
  tercatat = []
})

afterEach(() => {
  tutupDb()
  rmSync(folder, { recursive: true, force: true })
})

describe('AdapterOpenaiCompat', () => {
  it('jawaban teks biasa: pesan user, teks, lalu hasil', async () => {
    const adapter = buat([sse([deltaTeks('Halo'), deltaTeks(' dunia'), selesai, '[DONE]'])])
    await adapter.tamat

    expect(jenis()).toEqual(['pesan_user', 'teks', 'hasil'])
    expect(ambilSesi(node)?.status).toBe('nunggu')
    const teks = daftarEvent(node).find((e) => e.jenis === 'teks')
    expect(JSON.parse(teks!.isi)).toMatchObject({
      message: { content: [{ type: 'text', text: 'Halo dunia' }] }
    })
    const badan = tercatat[0] as {
      model: string
      stream: boolean
      tools: unknown[]
      messages: { role: string }[]
    }
    expect(badan.model).toBe('glm-4.6')
    expect(badan.stream).toBe(true)
    expect(badan.tools.length).toBeGreaterThan(0)
    expect(badan.messages.at(-1)).toEqual({ role: 'user', content: 'halo' })
  })

  it('alat tanpa izin (baca berkas) langsung dijalankan lalu dilanjutkan', async () => {
    writeFileSync(join(folder, 'a.txt'), 'isi berkas', 'utf8')
    const adapter = buat([
      sse([deltaTool(0, 'c1', 'baca_berkas', '{"path":"a.txt"}'), selesai]),
      sse([deltaTeks('Isinya: isi berkas'), selesai])
    ])
    await adapter.tamat

    expect(jenis()).toEqual(['pesan_user', 'tool_use', 'tool_result', 'teks', 'hasil'])
    const hasilTool = daftarEvent(node).find((e) => e.jenis === 'tool_result')
    expect(hasilTool!.isi).toContain('isi berkas')
    const kedua = tercatat[1] as { messages: { role: string }[] }
    expect(kedua.messages.some((m) => m.role === 'tool')).toBe(true)
  })

  it('izin ditolak: berkas tidak ditulis, model diberi tahu', async () => {
    const adapter = buat(
      [
        sse([deltaTool(0, 'c2', 'tulis_berkas', '{"path":"b.txt","isi":"x"}'), selesai]),
        sse([deltaTeks('Baik, tidak kutulis.'), selesai])
      ],
      {
        mintaIzinFn: async () => false
      }
    )
    await adapter.tamat

    expect(existsSync(join(folder, 'b.txt'))).toBe(false)
    const hasilTool = daftarEvent(node).find((e) => e.jenis === 'tool_result')
    expect(hasilTool!.isi).toContain('tidak mengizinkan')
  })

  it('mode Auto: alat tulis langsung jalan tanpa kartu izin', async () => {
    const diminta: string[] = []
    const adapter = buat(
      [
        sse([deltaTool(0, 'c4', 'tulis_berkas', '{"path":"auto.txt","isi":"x"}'), selesai]),
        sse([deltaTeks('Sudah ditulis.'), selesai])
      ],
      {
        modeIzin: 'auto',
        mintaIzinFn: async () => {
          diminta.push('tanya')
          return false
        }
      }
    )
    await adapter.tamat

    expect(diminta).toEqual([])
    expect(existsSync(join(folder, 'auto.txt'))).toBe(true)
    expect(jenis()).not.toContain('izin')
  })

  it('mode Plan: tulis berkas ditolak tanpa bertanya, model diminta menulis rencana', async () => {
    const diminta: string[] = []
    const adapter = buat(
      [
        sse([deltaTool(0, 'c5', 'tulis_berkas', '{"path":"rencana.txt","isi":"x"}'), selesai]),
        sse([deltaTeks('Ini rencanaku.'), selesai])
      ],
      {
        modeIzin: 'rencana',
        mintaIzinFn: async () => {
          diminta.push('tanya')
          return true
        }
      }
    )
    await adapter.tamat

    expect(diminta).toEqual([])
    expect(existsSync(join(folder, 'rencana.txt'))).toBe(false)
    const hasilTool = daftarEvent(node).find((e) => e.jenis === 'tool_result')
    expect(hasilTool!.isi).toContain('Mode Plan')
  })

  it('ganti mode izin di tengah giliran berlaku untuk alat berikutnya', async () => {
    let tanya = 0
    const adapter = buat(
      [
        sse([
          deltaTool(0, 'c6', 'tulis_berkas', '{"path":"satu.txt","isi":"x"}'),
          deltaTool(1, 'c7', 'tulis_berkas', '{"path":"dua.txt","isi":"y"}'),
          selesai
        ]),
        sse([deltaTeks('Dua berkas beres.'), selesai])
      ],
      {
        modeIzin: 'tanya_dulu',
        mintaIzinFn: async () => {
          tanya++
          // Kartu izin pertama dijawab, lalu user pindah chip ke Accept edits.
          adapter.aturModeIzin('terima_edit')
          return true
        }
      }
    )
    await adapter.tamat

    expect(tanya).toBe(1)
    expect(existsSync(join(folder, 'satu.txt'))).toBe(true)
    expect(existsSync(join(folder, 'dua.txt'))).toBe(true)
  })

  it('izin dari panel chat: status butuh_kamu selama menunggu, lalu lanjut', async () => {
    const adapter = buat([
      sse([deltaTool(0, 'c3', 'tulis_berkas', '{"path":"c.txt","isi":"halo"}'), selesai]),
      sse([deltaTeks('Selesai.'), selesai])
    ])

    await new Promise((r) => setTimeout(r, 20))
    const menunggu = permintaanMenunggu(node)
    expect(menunggu).toHaveLength(1)
    expect(menunggu[0]!.ringkas).toBe('Tulis c.txt')
    expect(ambilSesi(node)?.status).toBe('butuh_kamu')
    expect(jenis()).toContain('izin')

    expect(jawabIzin(menunggu[0]!.id, true)).toBe(true)
    await adapter.tamat

    expect(existsSync(join(folder, 'c.txt'))).toBe(true)
    expect(jenis()).toContain('izin_jawab')
    expect(ambilSesi(node)?.status).toBe('nunggu')
  })

  it('gateway menolak: kendala dan event error, tanpa menjatuhkan aplikasi', async () => {
    const adapter = buat([], {
      fetchFn: (async () =>
        ({
          ok: false,
          status: 401,
          body: null,
          text: async () => 'kunci salah'
        }) as unknown as Response) as unknown as typeof fetch
    })
    await adapter.tamat

    expect(ambilSesi(node)?.status).toBe('kendala')
    const galat = daftarEvent(node).find((e) => e.jenis === 'error')
    expect(galat!.isi).toContain('401')
    expect(galat!.isi).toContain('kunci salah')
  })
})
