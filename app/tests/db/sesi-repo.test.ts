import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { StatusChat } from '../../src/shared/tipe'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

let grup: number

function chat(nama: string, status: StatusChat, parent = grup): number {
  const id = nodeRepo.buatNode({ jenis: 'chat', nama, parent_id: parent }).id
  sesiRepo.buatSesi({ node_id: id, provider_id: 1, status })
  return id
}

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  grup = nodeRepo.buatNode({ jenis: 'grup', nama: 'Kasir' }).id
})

afterEach(() => tutupDb())

describe('hitungStatusChat (T-126)', () => {
  it('menghitung chat per status untuk tray', () => {
    chat('a', 'jalan')
    chat('b', 'jalan')
    chat('c', 'butuh_kamu')
    chat('d', 'kendala')
    chat('e', 'nunggu')

    expect(sesiRepo.hitungStatusChat()).toEqual({
      jalan: 2,
      butuh_kamu: 1,
      kendala: 1,
      nunggu: 1
    })
  })

  it('chat yang diarsip tidak ikut dihitung', () => {
    chat('a', 'jalan')
    nodeRepo.arsipNode(chat('b', 'jalan'))

    expect(sesiRepo.hitungStatusChat()).toEqual({ jalan: 1 })
  })

  it('tanpa sesi sama sekali hasilnya kosong', () => {
    expect(sesiRepo.hitungStatusChat()).toEqual({})
  })
})
