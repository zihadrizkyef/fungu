/** Uji daftar chat untuk menu `#` (T-130): nama, jalur grup, status; arsip dan chat sendiri dibuang. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

let akar: number
let kerja: number
let dalam: number

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  akar = nodeRepo.buatNode({ jenis: 'grup', nama: 'Second Brain' }).id
  kerja = nodeRepo.buatNode({ jenis: 'grup', nama: 'Kerjaan', parent_id: akar }).id
  dalam = nodeRepo.buatNode({ jenis: 'grup', nama: 'Olsera', parent_id: kerja }).id
})

afterEach(() => tutupDb())

function chat(nama: string, parent: number | null = dalam, status?: 'jalan' | 'beres'): number {
  const id = nodeRepo.buatNode({ jenis: 'chat', nama, parent_id: parent }).id
  if (status) sesiRepo.buatSesi({ node_id: id, provider_id: 1, status })
  return id
}

const namaDi = (kecuali: number): string[] => nodeRepo.daftarChatRujukan(kecuali).map((c) => c.nama)

describe('daftarChatRujukan', () => {
  it('mengirim nama, jalur grup, dan status; chat tanpa sesi dianggap nunggu', () => {
    const a = chat('Perbaiki login', dalam, 'jalan')
    chat('Catatan rilis', null)

    const daftar = nodeRepo.daftarChatRujukan(-1)
    expect(daftar).toEqual(
      expect.arrayContaining([
        { id: a, nama: 'Perbaiki login', grup: 'Second Brain › Kerjaan › Olsera', status: 'jalan' },
        { id: expect.any(Number), nama: 'Catatan rilis', grup: '', status: 'nunggu' }
      ])
    )
    expect(daftar).toHaveLength(2)
  })

  it('membuang chat yang diarsip dan chat itu sendiri', () => {
    const a = chat('A')
    const b = chat('B')
    const arsip = chat('C')
    nodeRepo.arsipNode(arsip)

    expect(namaDi(a).sort()).toEqual(['B'])
    expect(namaDi(b).sort()).toEqual(['A'])
  })

  it('membatasi jumlah baris', () => {
    for (let i = 0; i < 5; i += 1) chat(`chat ${i}`)
    expect(nodeRepo.daftarChatRujukan(-1, 3)).toHaveLength(3)
  })
})
