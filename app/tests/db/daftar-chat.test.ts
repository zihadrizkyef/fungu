import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CHAT_PER_HALAMAN } from '../../src/shared/konstanta'
import type { StatusChat, TabDaftarChat } from '../../src/shared/tipe'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

let grup: number

function chat(nama: string, status: StatusChat, parent = grup, aktif?: string): number {
  const id = nodeRepo.buatNode({ jenis: 'chat', nama, parent_id: parent }).id
  sesiRepo.buatSesi({ node_id: id, provider_id: 1, status })
  if (aktif) sesiRepo.ubahSesi(id, { aktif_terakhir: aktif })
  return id
}

const namaDi = (tab: TabDaftarChat): string[] =>
  nodeRepo.daftarChatGrup({ grup_id: grup, tab }).baris.map((b) => b.nama)

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  grup = nodeRepo.buatNode({ jenis: 'grup', nama: 'Kasir' }).id
})

afterEach(() => tutupDb())

describe('daftarChatGrup', () => {
  it('memisahkan tab Aktif, Beres, dan Arsip', () => {
    chat('a', 'jalan')
    chat('b', 'nunggu')
    chat('c', 'beres')
    nodeRepo.arsipNode(chat('d', 'beres'))

    expect(namaDi('aktif').sort()).toEqual(['a', 'b'])
    expect(namaDi('beres')).toEqual(['c'])
    expect(namaDi('arsip')).toEqual(['d'])
    expect(nodeRepo.daftarChatGrup({ grup_id: grup, tab: 'aktif' }).hitung).toEqual({
      aktif: 2,
      beres: 1,
      arsip: 1
    })
  })

  it('tab Aktif berurut: butuh_kamu, kendala, jalan, nunggu, lalu terbaru', () => {
    chat('nunggu-lama', 'nunggu', grup, '2026-01-01')
    chat('nunggu-baru', 'nunggu', grup, '2026-02-01')
    chat('jalan', 'jalan', grup, '2026-03-01')
    chat('kendala', 'kendala')
    chat('butuh', 'butuh_kamu')
    expect(namaDi('aktif')).toEqual(['butuh', 'kendala', 'jalan', 'nunggu-baru', 'nunggu-lama'])
  })

  it('menelusuri grup bertingkat dan mengisi jalur', () => {
    const dalam = nodeRepo.buatNode({ jenis: 'grup', nama: 'Struk', parent_id: grup }).id
    const lebihDalam = nodeRepo.buatNode({ jenis: 'grup', nama: 'Printer', parent_id: dalam }).id
    chat('langsung', 'nunggu')
    chat('bersarang', 'nunggu', lebihDalam)
    const { baris } = nodeRepo.daftarChatGrup({ grup_id: grup, tab: 'aktif' })
    expect(Object.fromEntries(baris.map((b) => [b.nama, b.jalur]))).toEqual({
      langsung: '',
      bersarang: 'Struk › Printer'
    })
  })

  it('tidak menyertakan chat di luar grup', () => {
    const lain = nodeRepo.buatNode({ jenis: 'grup', nama: 'Lain' }).id
    chat('di-lain', 'nunggu', lain)
    chat('di-sini', 'nunggu')
    expect(nodeRepo.daftarChatGrup({ grup_id: grup, tab: 'aktif' }).total).toBe(1)
  })

  it('membagi per 30 dan total tetap utuh', () => {
    for (let i = 0; i < CHAT_PER_HALAMAN + 5; i++) chat(`chat ${i}`, 'nunggu')
    const h = (halaman: number): ReturnType<typeof nodeRepo.daftarChatGrup> =>
      nodeRepo.daftarChatGrup({ grup_id: grup, tab: 'aktif', halaman })
    expect([h(1).baris.length, h(2).baris.length, h(3).baris.length]).toEqual([30, 5, 0])
    expect(h(1).total).toBe(35)
    expect(new Set([...h(1).baris, ...h(2).baris].map((b) => b.node_id)).size).toBe(35)
  })

  it('menyaring nama tanpa peduli huruf besar; hitung tab tidak ikut tersaring', () => {
    chat('Struk Printer', 'nunggu')
    chat('Diskon', 'nunggu')
    const h = nodeRepo.daftarChatGrup({ grup_id: grup, tab: 'aktif', saring: 'struk' })
    expect(h.baris.map((b) => b.nama)).toEqual(['Struk Printer'])
    expect(h.total).toBe(1)
    expect(h.hitung.aktif).toBe(2)
  })

  it('karakter khusus LIKE dianggap huruf biasa', () => {
    chat('diskon 50%', 'nunggu')
    chat('diskon 5', 'nunggu')
    chat('a_b', 'nunggu')
    chat('axb', 'nunggu')
    const cari = (saring: string): string[] =>
      nodeRepo.daftarChatGrup({ grup_id: grup, tab: 'aktif', saring }).baris.map((b) => b.nama)
    expect(cari('50%')).toEqual(['diskon 50%'])
    expect(cari('a_b')).toEqual(['a_b'])
  })

  it('grup kosong menghasilkan daftar kosong', () => {
    expect(nodeRepo.daftarChatGrup({ grup_id: grup, tab: 'arsip' })).toEqual({
      baris: [],
      halaman: 1,
      total: 0,
      hitung: { aktif: 0, beres: 0, arsip: 0 }
    })
  })
})
