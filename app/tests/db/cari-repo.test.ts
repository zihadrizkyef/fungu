/** Uji pencarian cepat Ctrl K (T-052): nama, ringkasan, isi chat, arsip, dan urutan hasil. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import { cariNode, potongCuplikan, teksDariIsi } from '../../src/main/db/cari-repo'
import * as eventRepo from '../../src/main/db/event-repo'
import * as nodeRepo from '../../src/main/db/node-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'
import type { StatusChat } from '../../src/shared/tipe'

let akar: number
let olsera: number

function chat(
  nama: string,
  parent: number,
  status: StatusChat = 'nunggu',
  ringkasan?: string
): number {
  const id = nodeRepo.buatNode({ jenis: 'chat', nama, parent_id: parent }).id
  sesiRepo.buatSesi({ node_id: id, provider_id: 1, status, ringkasan })
  return id
}

const pesanUser = (teks: string): string =>
  JSON.stringify({ type: 'user', message: { role: 'user', content: teks } })
const balasan = (teks: string): string =>
  JSON.stringify({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'text', text: teks }] }
  })

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  akar = nodeRepo.buatNode({ jenis: 'grup', nama: 'Second Brain' }).id
  olsera = nodeRepo.buatNode({ jenis: 'grup', nama: 'Olsera POS', parent_id: akar }).id
})

afterEach(() => tutupDb())

describe('teksDariIsi', () => {
  it('hanya mengambil teks yang diketik atau dibaca, bukan penanda struktur', () => {
    expect(teksDariIsi(pesanUser('perbaiki login'))).toEqual(['perbaiki login'])
    expect(teksDariIsi(balasan('sudah beres'))).toEqual(['sudah beres'])
    expect(teksDariIsi(pesanUser('x')).join(' ')).not.toContain('user')
  })

  it('isi yang bukan JSON diabaikan', () => {
    expect(teksDariIsi('bukan json')).toEqual([])
  })
})

describe('potongCuplikan', () => {
  it('memotong di sekitar kecocokan dan memberi elipsis', () => {
    const panjang = `${'a '.repeat(60)}KATA KUNCI ${'b '.repeat(60)}`
    const c = potongCuplikan(panjang, 'kata kunci')
    expect(c).toContain('KATA KUNCI')
    expect(c.startsWith('…')).toBe(true)
    expect(c.endsWith('…')).toBe(true)
    expect(c.length).toBeLessThan(90)
  })

  it('teks pendek dikembalikan utuh dengan spasi dirapatkan', () => {
    expect(potongCuplikan('halo\n\n  dunia', 'dunia')).toBe('halo dunia')
  })
})

describe('cariNode', () => {
  it('menemukan chat dari nama dan menyebut jalur grupnya', () => {
    const id = chat('Perbaiki login', olsera)
    chat('Hal lain', olsera)
    const r = cariNode({ teks: 'login' })
    expect(r.hasil).toHaveLength(1)
    expect(r.hasil[0]).toMatchObject({
      node_id: id,
      jenis: 'chat',
      cocok: 'nama',
      jalur: 'Second Brain › Olsera POS'
    })
    expect(r.cocok).toBe(1)
    expect(r.total_chat).toBe(2)
  })

  it('tidak membedakan huruf besar kecil dan juga menemukan grup', () => {
    const r = cariNode({ teks: 'OLSERA' })
    expect(r.hasil.map((h) => h.node_id)).toEqual([olsera])
    expect(r.hasil[0].jenis).toBe('grup')
    expect(r.hasil[0].status).toBeNull()
  })

  it('menemukan dari ringkasan dengan cuplikan', () => {
    const id = chat('Chat A', olsera, 'nunggu', 'Selesai merapikan README bagian instalasi')
    const r = cariNode({ teks: 'readme' })
    expect(r.hasil[0]).toMatchObject({ node_id: id, cocok: 'ringkasan' })
    expect(r.hasil[0].cuplikan).toContain('README')
  })

  it('menemukan dari isi percakapan, pesan user maupun balasan agent', () => {
    const a = chat('Chat A', olsera)
    const b = chat('Chat B', olsera)
    eventRepo.tambahEvent({
      node_id: a,
      jenis: 'pesan_user',
      isi: pesanUser('tolong cek token midtrans')
    })
    eventRepo.tambahEvent({
      node_id: b,
      jenis: 'teks',
      isi: balasan('webhook midtrans sudah aman')
    })
    const r = cariNode({ teks: 'midtrans' })
    expect(r.hasil.map((h) => h.node_id).sort()).toEqual([a, b].sort())
    expect(r.hasil.every((h) => h.cocok === 'isi')).toBe(true)
    expect(r.hasil.find((h) => h.node_id === a)?.cuplikan).toContain('midtrans')
  })

  it('kata penanda struktur JSON tidak membuat semua chat cocok', () => {
    const a = chat('Chat A', olsera)
    eventRepo.tambahEvent({ node_id: a, jenis: 'pesan_user', isi: pesanUser('halo') })
    expect(cariNode({ teks: 'assistant' }).hasil).toHaveLength(0)
    expect(cariNode({ teks: 'role' }).hasil).toHaveLength(0)
  })

  it('karakter khusus LIKE dicari apa adanya', () => {
    const a = chat('Chat A', olsera)
    const b = chat('Chat B', olsera)
    eventRepo.tambahEvent({
      node_id: a,
      jenis: 'pesan_user',
      isi: pesanUser('diskon 50% hari ini')
    })
    eventRepo.tambahEvent({ node_id: b, jenis: 'pesan_user', isi: pesanUser('diskon 50 persen') })
    expect(cariNode({ teks: '50%' }).hasil.map((h) => h.node_id)).toEqual([a])
    expect(cariNode({ teks: '%' }).hasil.map((h) => h.node_id)).toEqual([a])
  })

  it('chat yang diarsip tetap ketemu, diberi tanda, dan diurutkan paling akhir', () => {
    const aktif = chat('Laporan aktif', olsera)
    const lama = chat('Laporan lama', olsera, 'beres')
    nodeRepo.arsipNode(lama)
    const r = cariNode({ teks: 'laporan' })
    expect(r.hasil.map((h) => h.node_id)).toEqual([aktif, lama])
    expect(r.hasil[1].diarsip).toBeTruthy()
  })

  it('kecocokan nama didahulukan, lalu status: butuh kamu sebelum nunggu sebelum beres', () => {
    const beres = chat('Tes beres', olsera, 'beres')
    const nunggu = chat('Tes nunggu', olsera, 'nunggu')
    const butuh = chat('Tes butuh', olsera, 'butuh_kamu')
    const isi = chat('Lain', olsera, 'butuh_kamu')
    eventRepo.tambahEvent({ node_id: isi, jenis: 'pesan_user', isi: pesanUser('ini tes isi') })
    const r = cariNode({ teks: 'tes' })
    expect(r.hasil.map((h) => h.node_id)).toEqual([butuh, nunggu, beres, isi])
  })

  it('teks kosong menampilkan chat yang belum beres dan belum diarsip', () => {
    const jalan = chat('Jalan', olsera, 'jalan')
    const beres = chat('Beres', olsera, 'beres')
    const arsip = chat('Arsip', olsera, 'nunggu')
    nodeRepo.arsipNode(arsip)
    const r = cariNode({ teks: '  ' })
    expect(r.hasil.map((h) => h.node_id)).toEqual([jalan])
    expect(r.hasil[0].cocok).toBe('baru')
    expect(r.hasil.map((h) => h.node_id)).not.toContain(beres)
  })

  it('membatasi jumlah hasil tetapi tetap melaporkan seluruh yang cocok', () => {
    for (let i = 0; i < 12; i++) chat(`Tugas ${i}`, olsera)
    const r = cariNode({ teks: 'tugas', batas: 5 })
    expect(r.hasil).toHaveLength(5)
    expect(r.cocok).toBe(12)
    expect(cariNode({ teks: 'tugas' }).hasil).toHaveLength(8)
    expect(cariNode({ teks: 'tugas', batas: 999 }).hasil).toHaveLength(12)
  })

  it('tidak menemukan apa-apa untuk teks yang tidak ada', () => {
    chat('Chat A', olsera)
    expect(cariNode({ teks: 'zzzz' })).toEqual({ hasil: [], cocok: 0, total_chat: 1 })
  })
})
