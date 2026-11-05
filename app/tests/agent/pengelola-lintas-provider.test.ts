import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FungsiSpawn, ProsesAnak } from '../../src/main/agent/claude/adapter'
import {
  GiliranBerjalanError,
  PengelolaSesi,
  pasangPembacaKunci,
  type AdapterAgent,
  type PermintaanAdapter
} from '../../src/main/agent/pengelola-sesi'
import { daftarEvent } from '../../src/main/db/event-repo'
import { bukaDb, db, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

class ProsesPalsu extends EventEmitter {
  pid = 1
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  tutup(kode = 0): void {
    this.stdout.end()
    setImmediate(() => this.emit('close', kode, null))
  }
}

/** Adapter palsu: mencatat permintaan, hidup sampai `selesai()`. */
class AdapterPalsu implements AdapterAgent {
  hidup = true
  pesan: string[] = []
  readonly tamat: Promise<void>
  private lepas!: () => void
  constructor(
    readonly permintaan: PermintaanAdapter,
    bisaKirim: boolean
  ) {
    this.tamat = new Promise((r) => (this.lepas = r))
    if (bisaKirim) this.kirimPesan = (isi) => void this.pesan.push(isi)
    this.pesan.push(permintaan.pesan)
  }
  kirimPesan?: (isi: string) => void
  selesai(): void {
    this.hidup = false
    this.permintaan.opsi.onKeluar?.({ kode: 0, sinyal: null, galat: null })
    this.lepas()
  }
  hentikan(): Promise<void> {
    this.selesai()
    return this.tamat
  }
}

const jenisProvider = ['cli_claude', 'cli_opencode', 'cli_commandcode', 'openai_compat'] as const
let nodeDi: Record<(typeof jenisProvider)[number], number>
let dibuat: Record<string, AdapterPalsu[]>

const pabrikPalsu = (jenis: string, bisaKirim: boolean) => (p: PermintaanAdapter) => {
  const a = new AdapterPalsu(p, bisaKirim)
  ;(dibuat[jenis] ??= []).push(a)
  return a
}

beforeEach(() => {
  const db = bukaDb(':memory:')
  nodeDi = {} as typeof nodeDi
  jenisProvider.forEach((jenis, i) => {
    db.prepare('INSERT INTO provider (nama, jenis, model_default) VALUES (?, ?, ?)').run(
      jenis,
      jenis,
      jenis === 'cli_opencode' ? 'anthropic/x' : null
    )
    const id = nodeRepo.buatNode({ jenis: 'chat', nama: jenis }).id
    sesiRepo.buatSesi({ node_id: id, provider_id: i + 1 })
    nodeDi[jenis] = id
  })
  dibuat = {}
})

afterEach(() => tutupDb())

const pengelola = () =>
  new PengelolaSesi({
    cli_claude: pabrikPalsu('cli_claude', true),
    cli_opencode: pabrikPalsu('cli_opencode', false),
    cli_commandcode: pabrikPalsu('cli_commandcode', false)
  })

describe('PengelolaSesi lintas provider', () => {
  it('memilih pabrik menurut provider.jenis chat', () => {
    const m = pengelola()
    m.kirim(nodeDi.cli_claude, 'a')
    m.kirim(nodeDi.cli_opencode, 'b')
    m.kirim(nodeDi.cli_commandcode, 'c')
    expect(Object.keys(dibuat).sort()).toEqual(['cli_claude', 'cli_commandcode', 'cli_opencode'])
    expect(dibuat.cli_opencode![0]!.permintaan).toMatchObject({
      nodeId: nodeDi.cli_opencode,
      pesan: 'b',
      model: 'anthropic/x'
    })
  })

  it('melanjutkan dengan engine_session_id dan model sesi', async () => {
    const m = pengelola()
    sesiRepo.ubahSesi(nodeDi.cli_commandcode, { engine_session_id: 'ses-9', model: 'mdl' })
    m.kirim(nodeDi.cli_commandcode, 'lanjut')
    expect(dibuat.cli_commandcode![0]!.permintaan).toMatchObject({
      lanjutDari: 'ses-9',
      model: 'mdl'
    })
  })

  it('adapter dengan kirimPesan memakai proses yang hidup; yang per-giliran menolak', () => {
    const m = pengelola()
    m.kirim(nodeDi.cli_claude, 'satu')
    m.kirim(nodeDi.cli_claude, 'dua')
    expect(dibuat.cli_claude).toHaveLength(1)
    expect(dibuat.cli_claude![0]!.pesan).toEqual(['satu', 'dua'])

    m.kirim(nodeDi.cli_opencode, 'satu')
    expect(() => m.kirim(nodeDi.cli_opencode, 'dua')).toThrow(GiliranBerjalanError)
    expect(dibuat.cli_opencode).toHaveLength(1)
  })

  it('giliran selesai → pesan berikutnya membuat adapter baru', () => {
    const m = pengelola()
    m.kirim(nodeDi.cli_opencode, 'satu')
    dibuat.cli_opencode![0]!.selesai()
    expect(m.sedangJalan(nodeDi.cli_opencode)).toBe(false)
    m.kirim(nodeDi.cli_opencode, 'dua')
    expect(dibuat.cli_opencode).toHaveLength(2)
  })

  it('hentikan dan hentikanSemua bekerja untuk semua jenis', async () => {
    const m = pengelola()
    m.kirim(nodeDi.cli_claude, 'a')
    m.kirim(nodeDi.cli_commandcode, 'b')
    expect(await m.hentikan(nodeDi.cli_claude)).toBe(true)
    await m.hentikanSemua()
    expect(m.sedangJalan(nodeDi.cli_commandcode)).toBe(false)
  })

  it('openai_compat tanpa base URL: kendala + pesan jelas, tanpa crash', async () => {
    let keluar: unknown
    const a = pengelola().kirim(nodeDi.openai_compat, 'halo', { onKeluar: (i) => (keluar = i) })
    expect(a.hidup).toBe(false)
    await a.tamat
    expect(sesiRepo.ambilSesi(nodeDi.openai_compat)!.status).toBe('kendala')
    const ev = daftarEvent(nodeDi.openai_compat)
    expect(ev.map((e) => e.jenis)).toEqual(['pesan_user', 'error'])
    expect(JSON.parse(ev[1]!.isi).pesan).toMatch(/Base URL/)
    expect(keluar).toMatchObject({ galat: expect.stringContaining('Base URL') })
  })
})

describe('pabrik bawaan', () => {
  it('opencode dan commandcode lewat spawn palsu memakai argumen masing-masing', () => {
    const args: Record<string, string[]> = {}
    const spawnFn: FungsiSpawn = (p, a) => {
      args[p] = a
      return new ProsesPalsu() as unknown as ProsesAnak
    }
    const m = new PengelolaSesi()
    sesiRepo.ubahSesi(nodeDi.cli_opencode, { engine_session_id: 'oc-1' })
    m.kirim(nodeDi.cli_opencode, 'hai', { spawnFn, perintah: 'oc' })
    m.kirim(nodeDi.cli_commandcode, 'hai', { spawnFn, perintah: 'cc' })
    m.kirim(nodeDi.cli_claude, 'hai', { spawnFn, perintah: 'cl' })
    expect(args.oc).toEqual(
      expect.arrayContaining(['run', '--session', 'oc-1', '--model', 'anthropic/x'])
    )
    expect(args.cc).toEqual(expect.arrayContaining(['-p', '--output-format', 'json']))
    expect(args.cl).toContain('--input-format')
  })
})

describe('pabrik cli_claude_custom', () => {
  let nodeGateway: number

  /** Provider custom lewat Claude CLI + satu model berkonteks 200k. */
  function siapkanProvider(refKunci: string | null): void {
    const id = Number(
      db()
        .prepare(
          `INSERT INTO provider (nama, jenis, base_url, ref_kunci)
           VALUES ('Databyte CLI', 'cli_claude_custom', 'https://g.test/anthropic', ?)`
        )
        .run(refKunci).lastInsertRowid
    )
    db()
      .prepare(
        "INSERT INTO provider_model (provider_id, nama, konteks) VALUES (?, 'MiniMax-M3', 200000)"
      )
      .run(id)
    nodeGateway = nodeRepo.buatNode({ jenis: 'chat', nama: 'gateway' }).id
    sesiRepo.buatSesi({ node_id: nodeGateway, provider_id: id })
  }

  afterEach(() => pasangPembacaKunci(() => null))

  it('menjalankan claude dengan env gateway, model, dan batas konteks provider', () => {
    siapkanProvider('kunci/1')
    pasangPembacaKunci((ref) => (ref === 'kunci/1' ? 'rahasia-gateway' : null))

    const args: string[][] = []
    const env: NodeJS.ProcessEnv[] = []
    const spawnFn: FungsiSpawn = (_p, a, o) => {
      args.push(a)
      env.push(o.env ?? {})
      return new ProsesPalsu() as unknown as ProsesAnak
    }
    new PengelolaSesi().kirim(nodeGateway, 'hai', { spawnFn, perintah: 'cl' })

    expect(args[0]).toEqual(expect.arrayContaining(['--model', 'MiniMax-M3']))
    expect(env[0]).toMatchObject({
      ANTHROPIC_BASE_URL: 'https://g.test/anthropic',
      ANTHROPIC_AUTH_TOKEN: 'rahasia-gateway',
      ANTHROPIC_MODEL: 'MiniMax-M3',
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000'
    })
  })

  it('tanpa kunci: kendala + pesan jelas, bukan crash', async () => {
    siapkanProvider(null)
    const a = new PengelolaSesi().kirim(nodeGateway, 'halo')
    expect(a.hidup).toBe(false)
    await a.tamat
    expect(sesiRepo.ambilSesi(nodeGateway)!.status).toBe('kendala')
    expect(JSON.parse(daftarEvent(nodeGateway)[1]!.isi).pesan).toMatch(/Kunci API/)
  })

  it('level effort di luar yang dikenal --effort tidak diteruskan', () => {
    siapkanProvider('kunci/2')
    pasangPembacaKunci(() => 'kunci-apa-saja')
    sesiRepo.ubahSesi(nodeGateway, { effort: 'turbo' })
    const args: string[][] = []
    const spawnFn: FungsiSpawn = (_p, a) => {
      args.push(a)
      return new ProsesPalsu() as unknown as ProsesAnak
    }
    new PengelolaSesi().kirim(nodeGateway, 'hai', { spawnFn, perintah: 'cl' })
    expect(args[0]).not.toContain('--effort')

    sesiRepo.ubahSesi(nodeGateway, { effort: 'high' })
    const kedua: string[][] = []
    new PengelolaSesi().kirim(nodeGateway, 'lagi', {
      spawnFn: (_p, a) => {
        kedua.push(a)
        return new ProsesPalsu() as unknown as ProsesAnak
      },
      perintah: 'cl'
    })
    expect(kedua[0]).toEqual(expect.arrayContaining(['--effort', 'high']))
  })
})
