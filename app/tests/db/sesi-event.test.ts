import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'
import * as eventRepo from '../../src/main/db/event-repo'

let grup: number
let chat: number

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  grup = nodeRepo.buatNode({ jenis: 'grup', nama: 'Grup' }).id
  chat = nodeRepo.buatNode({ jenis: 'chat', nama: 'Chat', parent_id: grup }).id
})

afterEach(() => tutupDb())

describe('sesi-repo', () => {
  it('sesi baru berstatus nunggu', () => {
    const sesi = sesiRepo.buatSesi({ node_id: chat, provider_id: 1 })
    expect(sesi.status).toBe('nunggu')
    expect(sesi.biaya_usd).toBe(0)
  })

  it('menolak sesi untuk grup', () => {
    expect(() => sesiRepo.buatSesi({ node_id: grup, provider_id: 1 })).toThrow(/chat/i)
  })

  it('mengubah status dan menambah biaya', () => {
    sesiRepo.buatSesi({ node_id: chat, provider_id: 1 })
    expect(sesiRepo.ubahStatus(chat, 'jalan').status).toBe('jalan')
    expect(sesiRepo.tambahBiaya(chat, 0.5).biaya_usd).toBe(0.5)
    expect(sesiRepo.ambilSesi(chat)?.aktif_terakhir).toBeTruthy()
  })
})

describe('event-repo', () => {
  it('menyimpan dan membaca event berurutan', () => {
    sesiRepo.buatSesi({ node_id: chat, provider_id: 1 })
    const pertama = eventRepo.tambahEvent({ node_id: chat, jenis: 'teks', isi: '{"a":1}' })
    eventRepo.tambahEvent({ node_id: chat, jenis: 'tool_use', isi: '{}', parent_tool_id: 't1' })
    expect(eventRepo.daftarEvent(chat)).toHaveLength(2)
    expect(eventRepo.daftarEvent(chat, { setelah: pertama.id })).toHaveLength(1)
  })
})

describe('muat bertahap event-repo (B09, T-133)', () => {
  it('daftarEventSebelum mengambil batch sebelum id tertentu, terlama dulu', () => {
    sesiRepo.buatSesi({ node_id: chat, provider_id: 1 })
    const a = eventRepo.tambahEvent({ node_id: chat, jenis: 'teks', isi: 'a' })
    const b = eventRepo.tambahEvent({ node_id: chat, jenis: 'teks', isi: 'b' })
    const c = eventRepo.tambahEvent({ node_id: chat, jenis: 'teks', isi: 'c' })
    // Batch sebelum c: dua event, urut lama → baru.
    const batch = eventRepo.daftarEventSebelum(chat, c.id, 2)
    expect(batch.map((e) => e.id)).toEqual([a.id, b.id])
    // Batas 1: cuma yang paling baru sebelum c.
    expect(eventRepo.daftarEventSebelum(chat, c.id, 1).map((e) => e.id)).toEqual([b.id])
    // Sebelum event pertama: kosong.
    expect(eventRepo.daftarEventSebelum(chat, a.id, 5)).toEqual([])
  })

  it('daftarEventTerakhir untuk muat N terakhir urut lama → baru', () => {
    sesiRepo.buatSesi({ node_id: chat, provider_id: 1 })
    for (const isi of ['a', 'b', 'c', 'd']) {
      eventRepo.tambahEvent({ node_id: chat, jenis: 'teks', isi })
    }
    const terakhir = eventRepo.daftarEventTerakhir(chat, 2)
    expect(terakhir.map((e) => e.isi)).toEqual(['c', 'd'])
  })
})
