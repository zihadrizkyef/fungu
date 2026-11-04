import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FungsiSpawn, ProsesAnak } from '../../../src/main/agent/claude/adapter'
import {
  AdapterCommandcode,
  susunArgumenCommandcode,
  type OpsiAdapterCommandcode
} from '../../../src/main/agent/commandcode/adapter'
import { daftarEvent } from '../../../src/main/db/event-repo'
import { bukaDb, tutupDb } from '../../../src/main/db/koneksi'
import * as nodeRepo from '../../../src/main/db/node-repo'
import * as sesiRepo from '../../../src/main/db/sesi-repo'
import { ndjson } from './fixture'

class ProsesPalsu extends EventEmitter {
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  masukan = ''
  stdinTertutup = false
  constructor() {
    super()
    this.stdin.on('data', (d: Buffer) => (this.masukan += d.toString()))
    this.stdin.on('finish', () => (this.stdinTertutup = true))
  }
  tutup(kode: number | null = 0): void {
    this.stdout.end()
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

const buat = (opsi: Partial<OpsiAdapterCommandcode> = {}) =>
  new AdapterCommandcode({
    nodeId: node,
    pesan: 'halo',
    perintah: 'cc',
    spawnFn: spawnPalsu,
    ...opsi
  })

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('CC', 'cli_commandcode')").run()
  node = nodeRepo.buatNode({ jenis: 'chat', nama: 'c' }).id
  sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
  palsu = new ProsesPalsu()
  panggilan = []
})

afterEach(() => tutupDb())

const jenisEvent = () => daftarEvent(node).map((e) => e.jenis)

describe('susunArgumenCommandcode', () => {
  it('default: hanya -p --output-format json (pesan lewat stdin)', () => {
    expect(susunArgumenCommandcode({})).toEqual(['-p', '--output-format', 'json'])
  })
  it('menambah --session, --model, --permission-mode, --trust bila diminta', () => {
    expect(
      susunArgumenCommandcode({ lanjutDari: 's1', model: 'm', modeIzin: 'plan', percaya: true })
    ).toEqual([
      '-p',
      '--output-format',
      'json',
      '--session',
      's1',
      '--model',
      'm',
      '--permission-mode',
      'plan',
      '--trust'
    ])
  })
})

describe('AdapterCommandcode', () => {
  it('men-spawn dengan folder kerja, pesan lewat stdin (aman berawalan -), stdin ditutup', async () => {
    buat({ folderKerja: 'D:\\proyek', pesan: '-x halo', argsAwal: ['skrip.mjs'] })
    expect(panggilan).toEqual([
      { perintah: 'cc', args: ['skrip.mjs', ...susunArgumenCommandcode({})], cwd: 'D:\\proyek' }
    ])
    await new Promise((r) => setImmediate(r))
    expect(palsu.masukan).toBe('-x halo')
    expect(palsu.stdinTertutup).toBe(true)
    expect(jenisEvent()).toEqual(['pesan_user'])
    expect(sesiRepo.ambilSesi(node)?.status).toBe('jalan')
  })

  it('giliran sukses: simpan event, isi session id & model, status → nunggu', async () => {
    const a = buat()
    palsu.stdout.write(
      ndjson('mulai', 'modelMulai', 'delta', 'toolAntre', 'toolSelesai', 'runEndOk', 'hasilOk')
    )
    palsu.tutup(0)
    await a.tamat
    expect(jenisEvent()).toEqual([
      'pesan_user',
      'sistem',
      'sistem',
      'stream',
      'tool_use',
      'tool_result',
      'sistem',
      'hasil'
    ])
    const sesi = sesiRepo.ambilSesi(node)
    expect(sesi?.engine_session_id).toBe('ses-1')
    expect(sesi?.model).toBe('meituan/LongCat-2.0:free')
    expect(sesi?.status).toBe('nunggu')
  })

  it('belum login (rekaman asli): satu event belum_login, status kendala, bukan crash', async () => {
    const a = buat()
    palsu.stdout.write(ndjson('mulai', 'modelMulai', 'runError', 'runEndGalat', 'hasilGalat'))
    palsu.stderr.write('Error: Authentication failed. Please run "cmdc login" first.')
    palsu.tutup(3)
    await a.tamat
    const semua = daftarEvent(node)
    const login = semua.filter((e) => e.isi.includes('belum_login'))
    expect(login).toHaveLength(1)
    expect(login[0].isi).toContain('commandcode login')
    expect(semua.map((e) => e.jenis).at(-1)).toBe('error')
    expect(sesiRepo.ambilSesi(node)?.status).toBe('kendala')
  })

  it('keluar kode 3 tanpa stream, stderr minta login → belum_login + kendala', async () => {
    const a = buat()
    palsu.stderr.write('Authentication failed. Please run "cmdc login" first.')
    palsu.tutup(3)
    await a.tamat
    expect(daftarEvent(node).filter((e) => e.isi.includes('belum_login'))).toHaveLength(1)
    expect(sesiRepo.ambilSesi(node)?.status).toBe('kendala')
  })

  it('baris terpotong dirangkai; baris rusak jadi event error', async () => {
    const a = buat()
    const semua = ndjson('delta')
    palsu.stdout.write(semua.slice(0, 20))
    palsu.stdout.write(semua.slice(20) + 'bukan json\n')
    palsu.tutup(0)
    await a.tamat
    expect(jenisEvent()).toEqual(['pesan_user', 'stream', 'error'])
  })

  it('gagal spawn → event error dan kendala', async () => {
    const a = buat()
    palsu.emit('error', new Error('ENOENT'))
    await a.tamat
    expect(jenisEvent()).toEqual(['pesan_user', 'error'])
    expect(sesiRepo.ambilSesi(node)?.status).toBe('kendala')
  })

  it('onEvent dan onKeluar dipanggil', async () => {
    const dapat: string[] = []
    let keluar: unknown = null
    const a = buat({ onEvent: (e) => dapat.push(e.jenis), onKeluar: (i) => (keluar = i) })
    palsu.stdout.write(ndjson('delta'))
    palsu.tutup(0)
    await a.tamat
    expect(dapat).toEqual(['stream'])
    expect(keluar).toEqual({ kode: 0, sinyal: null, galat: null })
  })

  it('hentikan: bunuhFn dipanggil, status nunggu, tanpa event error', async () => {
    let dibunuh = false
    const a = buat({
      bunuhFn: () => {
        dibunuh = true
        palsu.tutup(1)
      }
    })
    palsu.stdout.write(ndjson('delta'))
    await a.hentikan()
    expect(dibunuh).toBe(true)
    expect(a.hidup).toBe(false)
    expect(jenisEvent()).toEqual(['pesan_user', 'stream', 'sistem'])
    expect(sesiRepo.ambilSesi(node)?.status).toBe('nunggu')
  })
})
