import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FungsiSpawn, ProsesAnak } from '../../../src/main/agent/claude/adapter'
import {
  AdapterOpencode,
  susunArgumenOpencode,
  type OpsiAdapterOpencode
} from '../../../src/main/agent/opencode/adapter'
import { daftarEvent } from '../../../src/main/db/event-repo'
import { bukaDb, tutupDb } from '../../../src/main/db/koneksi'
import * as nodeRepo from '../../../src/main/db/node-repo'
import * as sesiRepo from '../../../src/main/db/sesi-repo'
import { ndjson } from './fixture'

class ProsesPalsu extends EventEmitter {
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  stdinTertutup = false
  constructor() {
    super()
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

const buat = (opsi: Partial<OpsiAdapterOpencode> = {}) =>
  new AdapterOpencode({ nodeId: node, pesan: 'halo', perintah: 'oc', spawnFn: spawnPalsu, ...opsi })

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('OC', 'cli_opencode')").run()
  node = nodeRepo.buatNode({ jenis: 'chat', nama: 'c' }).id
  sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
  palsu = new ProsesPalsu()
  panggilan = []
})

afterEach(() => tutupDb())

const jenisEvent = () => daftarEvent(node).map((e) => e.jenis)

describe('susunArgumenOpencode', () => {
  it('pesan paling akhir setelah `--`, tanpa opsi tambahan secara default', () => {
    expect(susunArgumenOpencode({ pesan: '-x halo' })).toEqual([
      'run',
      '--format',
      'json',
      '--',
      '-x halo'
    ])
  })
  it('menambah --session, --model, --auto bila diminta', () => {
    const a = susunArgumenOpencode({
      pesan: 'p',
      lanjutDari: 'ses_1',
      model: 'anthropic/x',
      otomatis: true
    })
    expect(a).toEqual([
      'run',
      '--format',
      'json',
      '--session',
      'ses_1',
      '--model',
      'anthropic/x',
      '--auto',
      '--',
      'p'
    ])
  })
})

describe('AdapterOpencode', () => {
  it('men-spawn dengan folder kerja, menutup stdin, dan menyimpan pesan user', async () => {
    buat({ folderKerja: 'D:\\proyek' })
    expect(panggilan).toEqual([
      { perintah: 'oc', args: susunArgumenOpencode({ pesan: 'halo' }), cwd: 'D:\\proyek' }
    ])
    await new Promise((r) => setImmediate(r))
    expect(palsu.stdinTertutup).toBe(true)
    expect(jenisEvent()).toEqual(['pesan_user'])
    expect(sesiRepo.ambilSesi(node)?.status).toBe('jalan')
  })

  it('menyimpan tiap baris, mengisi session id, biaya, status → nunggu', async () => {
    const a = buat({ model: 'anthropic/x' })
    palsu.stdout.write(ndjson('mulai', 'teks', 'tool', 'selesaiTool', 'selesai'))
    palsu.tutup(0)
    await a.tamat
    expect(jenisEvent()).toEqual(['pesan_user', 'sistem', 'teks', 'tool_use', 'sistem', 'hasil'])
    const sesi = sesiRepo.ambilSesi(node)
    expect(sesi?.engine_session_id).toBe('ses_abc')
    expect(sesi?.model).toBe('anthropic/x')
    expect(sesi?.biaya_usd).toBeCloseTo(0.03)
    expect(sesi?.status).toBe('nunggu')
  })

  it('baris terpotong di tengah dirangkai; baris rusak jadi event error', async () => {
    const a = buat()
    const semua = ndjson('teks')
    palsu.stdout.write(semua.slice(0, 20))
    palsu.stdout.write(semua.slice(20) + 'bukan json\n')
    palsu.tutup(0)
    await a.tamat
    expect(jenisEvent()).toEqual(['pesan_user', 'teks', 'error'])
  })

  it('event error dari CLI + keluar kode 1 → kendala (stderr ikut disimpan)', async () => {
    const a = buat()
    palsu.stdout.write(ndjson('error'))
    palsu.stderr.write('boom')
    palsu.tutup(1)
    await a.tamat
    expect(jenisEvent()).toEqual(['pesan_user', 'error', 'error'])
    expect(sesiRepo.ambilSesi(node)?.status).toBe('kendala')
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
    palsu.stdout.write(ndjson('teks'))
    palsu.tutup(0)
    await a.tamat
    expect(dapat).toEqual(['teks'])
    expect(keluar).toEqual({ kode: 0, sinyal: null, galat: null })
  })

  it('hentikan: memanggil bunuhFn, status nunggu (bukan kendala), tanpa event error', async () => {
    let dibunuh = false
    const a = buat({
      bunuhFn: () => {
        dibunuh = true
        palsu.tutup(1)
      }
    })
    palsu.stdout.write(ndjson('teks'))
    await a.hentikan()
    expect(dibunuh).toBe(true)
    expect(a.hidup).toBe(false)
    expect(jenisEvent()).toEqual(['pesan_user', 'teks', 'sistem'])
    expect(sesiRepo.ambilSesi(node)?.status).toBe('nunggu')
  })
})
