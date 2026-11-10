import { PassThrough } from 'node:stream'
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  AdapterClaude,
  barisPesanUser,
  susunArgumen,
  type FungsiSpawn,
  type OpsiAdapter,
  type ProsesAnak
} from '../../../src/main/agent/claude/adapter'
import { bukaDb, tutupDb } from '../../../src/main/db/koneksi'
import { daftarEvent } from '../../../src/main/db/event-repo'
import * as nodeRepo from '../../../src/main/db/node-repo'
import * as sesiRepo from '../../../src/main/db/sesi-repo'
import { ndjson } from './fixture'

class ProsesPalsu extends EventEmitter {
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  ditulis = ''
  constructor() {
    super()
    this.stdin.on('data', (d: Buffer) => (this.ditulis += d.toString()))
  }
  tutup(kode: number | null = 0): void {
    this.stdout.end()
    // beri kesempatan data terakhir terbaca sebelum 'close'
    setImmediate(() => this.emit('close', kode, null))
  }
}

let node: number
let palsu: ProsesPalsu
let panggilan: { perintah: string; args: string[]; cwd?: string }[]

const spawnPalsu: FungsiSpawn = (perintah, args, opsi) => {
  panggilan.push({ perintah, args, cwd: opsi.cwd })
  return palsu as unknown as ProsesAnak
}

const buat = (opsi: Partial<OpsiAdapter> = {}) =>
  new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu, ...opsi })

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  node = nodeRepo.buatNode({ jenis: 'chat', nama: 'c' }).id
  sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
  palsu = new ProsesPalsu()
  panggilan = []
})

afterEach(() => tutupDb())

describe('susunArgumen', () => {
  it('memakai stream-json dua arah dan tidak pernah --bare (K-03)', () => {
    const a = susunArgumen()
    expect(a).toEqual(
      expect.arrayContaining(['-p', '--output-format', 'stream-json', '--input-format'])
    )
    expect(a).toContain('--verbose')
    expect(a).not.toContain('--bare')
  })

  it('menambah --permission-mode bila diminta', () => {
    expect(susunArgumen({ modeIzin: 'plan' }).slice(-2)).toEqual(['--permission-mode', 'plan'])
    const a2 = susunArgumen({ model: 'opus', effort: 'high' })
    expect(a2.slice(-4)).toEqual(['--model', 'opus', '--effort', 'high'])
    expect(susunArgumen()).not.toContain('--model')
  })

  it('meneruskan server MCP lewat --mcp-config tanpa --strict-mcp-config (T-140)', () => {
    const config = '{"mcpServers":{"github":{"command":"npx"}}}'
    const a = susunArgumen({ mcpConfig: config })
    expect(a.slice(-2)).toEqual(['--mcp-config', config])
    // Server milik user sendiri (yang dipasang lewat CLI) harus tetap jalan.
    expect(a).not.toContain('--strict-mcp-config')
    expect(susunArgumen({ mcpConfig: null })).not.toContain('--mcp-config')
    expect(susunArgumen()).not.toContain('--mcp-config')
  })
})

describe('AdapterClaude', () => {
  it('men-spawn binary dengan folder kerja dan argumen yang benar', () => {
    buat({ folderKerja: 'D:/proyek', perintah: 'claude-x' })
    expect(panggilan).toHaveLength(1)
    expect(panggilan[0]!.perintah).toBe('claude-x')
    expect(panggilan[0]!.cwd).toBe('D:/proyek')
  })

  it('menyimpan event per baris (utuh sebagai JSON mentah), kecuali delta stream', async () => {
    const a = buat()
    palsu.stdout.write(ndjson('init', 'delta', 'teks', 'toolUse', 'toolResult', 'hasil'))
    palsu.tutup()
    await a.tamat

    const ev = daftarEvent(node)
    expect(ev.map((e) => e.jenis)).toEqual(['sistem', 'teks', 'tool_use', 'tool_result', 'hasil'])
    expect(JSON.parse(ev[0]!.isi)).toMatchObject({ subtype: 'init', session_id: 'ses-abc' })
  })

  it('simpanStream menyimpan delta juga', async () => {
    const dilihat: string[] = []
    const a = buat({
      simpanStream: true,
      onEvent: (e, t) => dilihat.push(`${e.jenis}:${t ? 'db' : '-'}`)
    })
    palsu.stdout.write(ndjson('delta', 'teks'))
    palsu.tutup()
    await a.tamat
    expect(daftarEvent(node).map((e) => e.jenis)).toEqual(['stream', 'teks'])
    expect(dilihat).toEqual(['stream:db', 'teks:db'])
  })

  it('onEvent tetap dipanggil untuk delta yang tidak disimpan', async () => {
    const dilihat: string[] = []
    const a = buat({ onEvent: (e, t) => dilihat.push(`${e.jenis}:${t ? 'db' : '-'}`) })
    palsu.stdout.write(ndjson('delta'))
    palsu.tutup()
    await a.tamat
    expect(dilihat).toEqual(['stream:-'])
    expect(daftarEvent(node)).toHaveLength(0)
  })

  it('mencatat session_id dan model dari init ke sesi', async () => {
    const a = buat()
    palsu.stdout.write(ndjson('init'))
    palsu.tutup()
    await a.tamat
    const s = sesiRepo.ambilSesi(node)!
    expect(s.engine_session_id).toBe('ses-abc')
    expect(s.model).toBe('claude-sonnet-5-5')
    expect(s.status).toBe('nunggu') // pemetaan status = T-031
  })

  it('event subagent menyimpan parent_tool_id', async () => {
    const a = buat()
    palsu.stdout.write(ndjson('subagent'))
    palsu.tutup()
    await a.tamat
    expect(daftarEvent(node)[0]!.parent_tool_id).toBe('toolu_9')
  })

  it('tahan baris terpotong antar potongan, baris rusak, dan baris tanpa newline di akhir', async () => {
    const a = buat()
    const semua = ndjson('teks') + 'bukan json\n' + ndjson('hasil').trimEnd()
    palsu.stdout.write(semua.slice(0, 20))
    palsu.stdout.write(semua.slice(20))
    palsu.tutup()
    await a.tamat

    const ev = daftarEvent(node)
    expect(ev.map((e) => e.jenis)).toEqual(['teks', 'error', 'hasil'])
    expect(JSON.parse(ev[1]!.isi)).toEqual({ rusak: true, baris: 'bukan json' })
  })

  it('kirimPesan menulis satu baris JSON ke stdin dan menyimpan pesan_user', () => {
    const a = buat()
    a.kirimPesan('halo "dunia"')
    expect(palsu.ditulis).toBe(barisPesanUser('halo "dunia"') + '\n')
    expect(JSON.parse(palsu.ditulis)).toEqual({
      type: 'user',
      message: { role: 'user', content: 'halo "dunia"' }
    })
    expect(daftarEvent(node).map((e) => e.jenis)).toEqual(['pesan_user'])
  })

  it('gambar lampiran dikirim sebagai blok image, riwayat hanya menyimpan keterangannya', () => {
    const a = buat()
    a.kirimPesan('lihat ini', {
      gambar: [{ mime: 'image/png', data: 'AAA' }],
      lampiran: [
        {
          nama: 'a.png',
          mime: 'image/png',
          ukuran: 3,
          jalur: 'C:/data/lampiran/1/a.png',
          gambar: true,
          thumb: 'data:image/jpeg;base64,AA'
        }
      ]
    })

    expect(JSON.parse(palsu.ditulis)).toEqual({
      type: 'user',
      message: {
        role: 'user',
        content: [
          { type: 'text', text: 'lihat ini' },
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAA' } }
        ]
      }
    })
    const tersimpan = JSON.parse(daftarEvent(node)[0]!.isi)
    expect(tersimpan).toMatchObject({
      type: 'user',
      message: { role: 'user', content: 'lihat ini' },
      lampiran: [{ nama: 'a.png', gambar: true }]
    })
    // Base64 gambar tidak ikut tersimpan di database.
    expect(daftarEvent(node)[0]!.isi).not.toContain('AAA')
  })

  it('keluar tidak normal menyimpan event error berisi kode dan stderr', async () => {
    const keluar: unknown[] = []
    const a = buat({ onKeluar: (i) => keluar.push(i) })
    palsu.stderr.write('Not logged in\n')
    await new Promise((r) => setImmediate(r))
    palsu.tutup(1)
    await a.tamat

    const ev = daftarEvent(node)
    expect(ev).toHaveLength(1)
    expect(JSON.parse(ev[0]!.isi)).toMatchObject({ kode: 1, stderr: 'Not logged in' })
    expect(keluar).toEqual([{ kode: 1, sinyal: null, galat: null }])
  })

  it('keluar normal (kode 0) tidak menambah event error', async () => {
    const a = buat()
    palsu.tutup(0)
    await a.tamat
    expect(daftarEvent(node)).toHaveLength(0)
  })

  it('gagal spawn (mis. binary tidak ada) dicatat sebagai error, sekali saja', async () => {
    const keluar: unknown[] = []
    const a = buat({ onKeluar: (i) => keluar.push(i) })
    palsu.emit('error', new Error('spawn claude ENOENT'))
    palsu.emit('close', null, null)
    await a.tamat
    const ev = daftarEvent(node)
    expect(ev).toHaveLength(1)
    expect(JSON.parse(ev[0]!.isi)).toEqual({ galat: 'spawn claude ENOENT' })
    expect(keluar).toEqual([{ kode: null, sinyal: null, galat: 'spawn claude ENOENT' }])
  })
  describe('status chat ikut berubah', () => {
    const status = () => sesiRepo.ambilSesi(node)?.status

    it('kirimPesan → jalan, result → nunggu (K-11)', async () => {
      const a = buat()
      a.kirimPesan('halo')
      expect(status()).toBe('jalan')
      palsu.stdout.write(ndjson('init', 'teks'))
      await new Promise((r) => setImmediate(r))
      expect(status()).toBe('jalan')
      palsu.stdout.write(ndjson('hasil'))
      palsu.tutup()
      await a.tamat
      expect(status()).toBe('nunggu')
    })

    it('proses mati kode ≠ 0 → kendala', async () => {
      const a = buat()
      a.kirimPesan('halo')
      palsu.tutup(1)
      await a.tamat
      expect(status()).toBe('kendala')
    })

    it('gagal spawn → kendala', async () => {
      const a = buat()
      a.kirimPesan('halo')
      palsu.emit('error', new Error('spawn claude ENOENT'))
      await a.tamat
      expect(status()).toBe('kendala')
    })

    it('chat beres tidak diubah agent', async () => {
      sesiRepo.ubahStatus(node, 'beres')
      const a = buat()
      palsu.stdout.write(ndjson('teks', 'hasil'))
      palsu.tutup()
      await a.tamat
      expect(status()).toBe('beres')
    })
  })
})
