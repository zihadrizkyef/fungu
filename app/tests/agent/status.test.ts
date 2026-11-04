import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { StatusChat } from '@shared/tipe'
import { parseBaris, type EventClaude } from '../../src/main/agent/claude/parser'
import { petakanStatus, type KejadianAgent } from '../../src/main/agent/status'
import { padaStatusBerubah, terapkanStatus } from '../../src/main/agent/perubahan-status'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'
import { BARIS_FIXTURE as FIXTURE } from './claude/fixture'

const ev = (objek: object): KejadianAgent => {
  const h = parseBaris(JSON.stringify(objek))
  if (!h.ok) throw new Error('fixture rusak')
  return { tipe: 'event', event: h.event as EventClaude }
}
const evFixture = (kunci: string): KejadianAgent => ev(FIXTURE[kunci]!)

describe('petakanStatus: baris tabel status', () => {
  it('jalan: agent menghasilkan teks, thinking, tool, atau delta', () => {
    for (const k of ['teks', 'thinking', 'toolUse', 'toolResult', 'delta', 'subagent']) {
      expect(petakanStatus('nunggu', evFixture(k))).toBe('jalan')
    }
  })

  it('jalan: pesan user mengubah dari status apa pun, termasuk beres dan kendala', () => {
    for (const s of ['nunggu', 'beres', 'kendala', 'butuh_kamu'] as StatusChat[]) {
      expect(petakanStatus(s, { tipe: 'pesan_user' })).toBe('jalan')
    }
    expect(petakanStatus('jalan', { tipe: 'pesan_user' })).toBeNull()
  })

  it('butuh_kamu: izin diminta; bertahan saat event kerja, kembali jalan setelah dijawab', () => {
    expect(petakanStatus('jalan', { tipe: 'izin_diminta' })).toBe('butuh_kamu')
    expect(petakanStatus('butuh_kamu', evFixture('subagent'))).toBeNull()
    expect(petakanStatus('butuh_kamu', { tipe: 'izin_dijawab' })).toBe('jalan')
    expect(petakanStatus('jalan', { tipe: 'izin_dijawab' })).toBeNull()
  })

  it('nunggu: result sukses (K-11), dari jalan maupun butuh_kamu', () => {
    expect(petakanStatus('jalan', evFixture('hasil'))).toBe('nunggu')
    expect(petakanStatus('butuh_kamu', evFixture('hasil'))).toBe('nunggu')
    expect(petakanStatus('nunggu', evFixture('hasil'))).toBeNull()
  })

  it('nunggu: keluar normal saat masih jalan', () => {
    expect(petakanStatus('jalan', { tipe: 'keluar', kode: 0, galat: null })).toBe('nunggu')
    expect(petakanStatus('nunggu', { tipe: 'keluar', kode: 0, galat: null })).toBeNull()
  })

  it('beres: hanya user; agent tidak bisa mengubahnya', () => {
    const agent: KejadianAgent[] = [
      evFixture('subagent'),
      evFixture('hasil'),
      { tipe: 'izin_diminta' },
      { tipe: 'keluar', kode: 1, galat: null }
    ]
    for (const k of agent) expect(petakanStatus('beres', k)).toBeNull()
  })

  it('kendala: result error (is_error atau subtype error_*)', () => {
    expect(petakanStatus('jalan', ev({ type: 'result', subtype: 'success', is_error: true }))).toBe(
      'kendala'
    )
    expect(petakanStatus('jalan', ev({ type: 'result', subtype: 'error_max_turns' }))).toBe(
      'kendala'
    )
  })

  it('kendala: kuota ditolak; kuota biasa tidak mengubah apa-apa', () => {
    const ditolak = ev({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } })
    expect(petakanStatus('jalan', ditolak)).toBe('kendala')
    expect(petakanStatus('jalan', evFixture('kuota'))).toBeNull()
    expect(petakanStatus('nunggu', evFixture('kuota'))).toBeNull()
  })

  it('kendala: proses mati dengan kode ≠ 0, sinyal, atau gagal spawn', () => {
    expect(petakanStatus('jalan', { tipe: 'keluar', kode: 1, galat: null })).toBe('kendala')
    expect(petakanStatus('jalan', { tipe: 'keluar', kode: null, galat: 'ENOENT' })).toBe('kendala')
    expect(petakanStatus('nunggu', { tipe: 'keluar', kode: 2, galat: null })).toBe('kendala')
  })

  it('kendala bertahan terhadap event kerja, tapi result sukses melepasnya', () => {
    expect(petakanStatus('kendala', evFixture('subagent'))).toBeNull()
    expect(petakanStatus('kendala', evFixture('hasil'))).toBe('nunggu')
  })

  it('event sistem, error baris rusak, dan lain tidak mengubah status', () => {
    const sistem = ev({ type: 'system', subtype: 'post_turn_summary', session_id: 's' })
    for (const s of ['jalan', 'nunggu', 'butuh_kamu', 'kendala', 'beres'] as StatusChat[]) {
      expect(petakanStatus(s, sistem)).toBeNull()
      expect(petakanStatus(s, ev({ type: 'aneh' }))).toBeNull()
    }
  })
})

describe('terapkanStatus (DB + pemancar)', () => {
  let node: number

  beforeEach(() => {
    const db = bukaDb(':memory:')
    db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
    node = nodeRepo.buatNode({ jenis: 'chat', nama: 'c' }).id
    sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
  })
  afterEach(() => tutupDb())

  it('menyimpan status, mengisi aktif_terakhir, dan mengumumkan perubahan', () => {
    const diumumkan: unknown[] = []
    const berhenti = padaStatusBerubah((p) => diumumkan.push(p))
    expect(terapkanStatus(node, { tipe: 'pesan_user' })).toBe('jalan')
    expect(sesiRepo.ambilSesi(node)?.status).toBe('jalan')
    expect(sesiRepo.ambilSesi(node)?.aktif_terakhir).not.toBeNull()
    expect(diumumkan).toEqual([{ nodeId: node, dari: 'nunggu', ke: 'jalan' }])

    // tidak berubah → tidak diumumkan
    expect(terapkanStatus(node, { tipe: 'pesan_user' })).toBeNull()
    expect(diumumkan).toHaveLength(1)

    berhenti()
    terapkanStatus(node, evFixture('hasil'))
    expect(diumumkan).toHaveLength(1)
    expect(sesiRepo.ambilSesi(node)?.status).toBe('nunggu')
  })

  it('pendengar yang error tidak menggagalkan penyimpanan', () => {
    const berhenti = padaStatusBerubah(() => {
      throw new Error('pendengar rusak')
    })
    expect(terapkanStatus(node, { tipe: 'pesan_user' })).toBe('jalan')
    berhenti()
  })

  it('node tanpa sesi diabaikan', () => {
    expect(terapkanStatus(9999, { tipe: 'pesan_user' })).toBeNull()
  })
})
