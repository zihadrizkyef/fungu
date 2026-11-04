import { PassThrough } from 'node:stream'
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  AdapterClaude,
  susunArgumen,
  type FungsiSpawn,
  type ProsesAnak
} from '../../../src/main/agent/claude/adapter'
import { PengelolaSesi } from '../../../src/main/agent/pengelola-sesi'
import { bukaDb, tutupDb } from '../../../src/main/db/koneksi'
import { daftarEvent } from '../../../src/main/db/event-repo'
import * as nodeRepo from '../../../src/main/db/node-repo'
import * as sesiRepo from '../../../src/main/db/sesi-repo'
import { ndjson } from './fixture'

class ProsesPalsu extends EventEmitter {
  pid = 4242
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
    setImmediate(() => this.emit('close', kode, null))
  }
}

let node: number
let semua: ProsesPalsu[]
let args: string[][]
let dibunuh: number

const spawnPalsu: FungsiSpawn = (_p, a) => {
  args.push(a)
  const p = new ProsesPalsu()
  semua.push(p)
  return p as unknown as ProsesAnak
}
/** Mensimulasikan taskkill: proses keluar dengan kode paksa 1. */
const bunuhPalsu = (p: ProsesAnak): void => {
  dibunuh++
  ;(p as unknown as ProsesPalsu).tutup(1)
}

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  node = nodeRepo.buatNode({ jenis: 'chat', nama: 'c' }).id
  sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
  semua = []
  args = []
  dibunuh = 0
})

afterEach(() => tutupDb())

describe('susunArgumen --resume', () => {
  it('menambah --resume <id> bila lanjutDari diisi', () => {
    const a = susunArgumen({ lanjutDari: 'ses-1', modeIzin: 'plan' })
    expect(a).toEqual(expect.arrayContaining(['--resume', 'ses-1']))
    expect(a.indexOf('ses-1')).toBe(a.indexOf('--resume') + 1)
    expect(susunArgumen()).not.toContain('--resume')
  })
})

describe('AdapterClaude.hentikan', () => {
  it('membunuh pohon proses, mencatat event, dan status jadi nunggu (bukan kendala)', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu, bunuhFn: bunuhPalsu })
    a.kirimPesan('halo')
    expect(sesiRepo.ambilSesi(node)!.status).toBe('jalan')
    await a.hentikan()

    expect(dibunuh).toBe(1)
    expect(a.hidup).toBe(false)
    expect(sesiRepo.ambilSesi(node)!.status).toBe('nunggu')
    const ev = daftarEvent(node).map((e) => e.jenis)
    expect(ev).toContain('sistem')
    expect(ev).not.toContain('error')
  })

  it('melaporkan keluar tanpa kode paksa, dan dua kali panggil hanya membunuh sekali', async () => {
    let info: unknown
    const a = new AdapterClaude({
      nodeId: node,
      spawnFn: spawnPalsu,
      bunuhFn: bunuhPalsu,
      onKeluar: (i) => (info = i)
    })
    await Promise.all([a.hentikan(), a.hentikan()])
    expect(dibunuh).toBe(1)
    expect(info).toEqual({ kode: null, sinyal: null, galat: null })
  })

  it('tidak berbuat apa-apa kalau proses sudah selesai', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu, bunuhFn: bunuhPalsu })
    semua[0]!.tutup(0)
    await a.tamat
    await a.hentikan()
    expect(dibunuh).toBe(0)
  })
})

describe('PengelolaSesi', () => {
  const baru = () => new PengelolaSesi()
  const opsi = { spawnFn: spawnPalsu, bunuhFn: bunuhPalsu }

  it('pesan pertama: spawn tanpa --resume; pesan kedua memakai proses yang sama', () => {
    const m = baru()
    m.kirim(node, 'satu', opsi)
    m.kirim(node, 'dua', opsi)
    expect(semua).toHaveLength(1)
    expect(args[0]).not.toContain('--resume')
    expect(semua[0]!.ditulis.trim().split('\n')).toHaveLength(2)
    expect(m.sedangJalan(node)).toBe(true)
  })

  it('setelah proses keluar, pesan baru men-spawn ulang dengan --resume id dari init', async () => {
    const m = baru()
    const a = m.kirim(node, 'satu', opsi)
    semua[0]!.stdout.write(ndjson('init', 'hasil'))
    semua[0]!.tutup(0)
    await a.tamat
    expect(sesiRepo.ambilSesi(node)!.engine_session_id).toBe('ses-abc')
    expect(m.sedangJalan(node)).toBe(false)

    m.kirim(node, 'dua', opsi)
    expect(semua).toHaveLength(2)
    const a2 = args[1]!
    expect(a2[a2.indexOf('--resume') + 1]).toBe('ses-abc')
    expect(sesiRepo.ambilSesi(node)!.status).toBe('jalan')
  })

  it('hentikan membunuh proses chat itu saja; tanpa proses aktif mengembalikan false', async () => {
    const m = baru()
    expect(await m.hentikan(node)).toBe(false)
    m.kirim(node, 'satu', opsi)
    expect(await m.hentikan(node)).toBe(true)
    expect(m.sedangJalan(node)).toBe(false)
    expect(dibunuh).toBe(1)
    expect(sesiRepo.ambilSesi(node)!.status).toBe('nunggu')
  })

  it('menolak chat tanpa sesi', () => {
    const lain = nodeRepo.buatNode({ jenis: 'chat', nama: 'x' }).id
    expect(() => baru().kirim(lain, 'hai', opsi)).toThrow(/belum punya sesi/)
  })

  it('hentikanSemua menghentikan semua chat aktif', async () => {
    const lain = nodeRepo.buatNode({ jenis: 'chat', nama: 'x' }).id
    sesiRepo.buatSesi({ node_id: lain, provider_id: 1 })
    const m = baru()
    m.kirim(node, 'a', opsi)
    m.kirim(lain, 'b', opsi)
    await m.hentikanSemua()
    expect(dibunuh).toBe(2)
  })
})
