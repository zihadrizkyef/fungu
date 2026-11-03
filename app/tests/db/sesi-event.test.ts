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
