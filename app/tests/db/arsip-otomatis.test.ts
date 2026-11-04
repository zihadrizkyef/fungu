import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { StatusChat } from '../../src/shared/tipe'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

const SEKARANG = new Date('2026-11-10T12:00:00.000Z')
const HARI = 24 * 60 * 60 * 1000
const lalu = (ms: number): string => new Date(SEKARANG.getTime() - ms).toISOString()

let grup: number

function chat(status: StatusChat, aktif: string | null): number {
  const id = nodeRepo.buatNode({ jenis: 'chat', nama: `c${status}`, parent_id: grup }).id
  sesiRepo.buatSesi({ node_id: id, provider_id: 1, status })
  sesiRepo.ubahSesi(id, { aktif_terakhir: aktif })
  return id
}

const diarsip = (id: number): boolean => nodeRepo.ambilNode(id)!.diarsip !== null

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  grup = nodeRepo.buatNode({ jenis: 'grup', nama: 'Kasir' }).id
})

afterEach(() => tutupDb())

describe('arsipkanBeresLama', () => {
  it('mengarsipkan chat beres lebih dari 7 hari, menjaga yang tepat 7 hari atau lebih baru', () => {
    const lama = chat('beres', lalu(7 * HARI + 1000))
    const tepat = chat('beres', lalu(7 * HARI))
    const baru = chat('beres', lalu(6 * HARI))

    expect(nodeRepo.arsipkanBeresLama(SEKARANG)).toBe(1)
    expect(diarsip(lama)).toBe(true)
    expect(diarsip(tepat)).toBe(false)
    expect(diarsip(baru)).toBe(false)
    expect(nodeRepo.ambilNode(lama)!.diarsip).toBe(SEKARANG.toISOString())
  })

  it('hanya menyentuh chat beres: status lain dan chat tanpa waktu dibiarkan', () => {
    const ids = [
      chat('nunggu', lalu(30 * HARI)),
      chat('jalan', lalu(30 * HARI)),
      chat('butuh_kamu', lalu(30 * HARI)),
      chat('kendala', lalu(30 * HARI)),
      chat('beres', null)
    ]
    expect(nodeRepo.arsipkanBeresLama(SEKARANG)).toBe(0)
    expect(ids.some(diarsip)).toBe(false)
  })

  it('tidak mengubah chat yang sudah diarsip dan aman dijalankan berulang', () => {
    const id = chat('beres', lalu(10 * HARI))
    expect(nodeRepo.arsipkanBeresLama(SEKARANG)).toBe(1)
    const stempel = nodeRepo.ambilNode(id)!.diarsip
    expect(nodeRepo.arsipkanBeresLama(new Date(SEKARANG.getTime() + HARI))).toBe(0)
    expect(nodeRepo.ambilNode(id)!.diarsip).toBe(stempel)
  })

  it('batas hari bisa diganti', () => {
    const id = chat('beres', lalu(2 * HARI))
    expect(nodeRepo.arsipkanBeresLama(SEKARANG, 1)).toBe(1)
    expect(diarsip(id)).toBe(true)
  })

  it('menandai beres lewat ubahSesi mencatat jamnya, jadi tidak langsung diarsip', () => {
    const id = chat('nunggu', lalu(60 * HARI))
    sesiRepo.ubahSesi(id, { status: 'beres' })
    expect(nodeRepo.arsipkanBeresLama()).toBe(0)
    expect(diarsip(id)).toBe(false)
  })
})

describe('pulihkanDariArsip', () => {
  it('mengembalikan chat ke kanvas sebagai nunggu dan tidak diarsip lagi', () => {
    const id = chat('beres', lalu(10 * HARI))
    nodeRepo.arsipkanBeresLama(SEKARANG)

    const node = nodeRepo.pulihkanDariArsip(id)
    expect(node.diarsip).toBeNull()
    expect(sesiRepo.ambilSesi(id)!.status).toBe('nunggu')
    expect(nodeRepo.arsipkanBeresLama(new Date(Date.now() + 30 * HARI))).toBe(0)
    expect(diarsip(id)).toBe(false)
  })

  it('chat yang diarsip manual dengan status lain tetap berstatus sama', () => {
    const id = chat('jalan', lalu(HARI))
    nodeRepo.arsipNode(id)
    nodeRepo.pulihkanDariArsip(id)
    expect(diarsip(id)).toBe(false)
    expect(sesiRepo.ambilSesi(id)!.status).toBe('jalan')
  })

  it('grup yang diarsip bisa dipulihkan tanpa menyentuh sesi', () => {
    nodeRepo.arsipNode(grup)
    expect(nodeRepo.pulihkanDariArsip(grup).diarsip).toBeNull()
  })
})
