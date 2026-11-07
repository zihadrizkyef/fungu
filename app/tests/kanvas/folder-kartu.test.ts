/** Uji folder kerja di kartu (T-069): folder efektif, peringatan, dan tinggi kartu. Murni, tanpa DB. */
import { describe, expect, it } from 'vitest'
import type { JenisProvider, Node, Sesi } from '@shared/tipe'
import { bangunPohon, cariFolder, ratakanKartu } from '../../src/renderer/kanvas/pohon'
import { adaBarisInfo, ukuranKartu } from '../../src/renderer/kanvas/tata-letak'

let seq = 1000

function node(parsial: Partial<Node> & Pick<Node, 'nama'>): Node {
  return {
    id: seq++,
    parent_id: null,
    jenis: 'grup',
    ikon: null,
    warna: null,
    folder_kerja: null,
    bintang: 0,
    dilipat: 0,
    urutan: 0,
    geser_x: 0,
    geser_y: 0,
    lebar: null,
    tinggi: null,
    dibuat: '2026-11-05',
    diarsip: null,
    ...parsial
  }
}

function sesi(nodeId: number, providerId: number): Sesi {
  return {
    node_id: nodeId,
    provider_id: providerId,
    model: null,
    effort: null,
    status: 'nunggu',
    mode_izin: 'tanya',
    engine_session_id: null,
    worktree: null,
    ringkasan: null,
    biaya_usd: 0,
    aktif_terakhir: null
  }
}

const peta = (...n: Node[]): Map<number, Node> => new Map(n.map((x) => [x.id, x]))

describe('cariFolder', () => {
  it('memakai folder milik sendiri lebih dulu', () => {
    const grup = node({ nama: 'Olsera', folder_kerja: 'D:/Dev/olsera' })
    const chat = node({ nama: 'Login', jenis: 'chat', parent_id: grup.id, folder_kerja: 'D:/lain' })
    expect(cariFolder(chat, peta(grup, chat))).toEqual({
      path: 'D:/lain',
      asal: 'sendiri',
      asalNama: null
    })
  })

  it('mewarisi dari induk terdekat dan menyebut nama grupnya', () => {
    const akar = node({ nama: 'Kantor', folder_kerja: 'D:/kantor' })
    const grup = node({ nama: 'Olsera', parent_id: akar.id, folder_kerja: 'D:/Dev/olsera' })
    const sub = node({ nama: 'POS', parent_id: grup.id })
    const chat = node({ nama: 'Login', jenis: 'chat', parent_id: sub.id })
    expect(cariFolder(chat, peta(akar, grup, sub, chat))).toEqual({
      path: 'D:/Dev/olsera',
      asal: 'warisan',
      asalNama: 'Olsera'
    })
  })

  it('null bila tidak ada satu pun folder di atasnya', () => {
    const grup = node({ nama: 'Kosong' })
    const chat = node({ nama: 'Chat', jenis: 'chat', parent_id: grup.id })
    expect(cariFolder(chat, peta(grup, chat))).toBeNull()
  })

  it('tidak berputar selamanya bila data induknya melingkar', () => {
    const a = node({ nama: 'A' })
    const b = node({ nama: 'B', parent_id: a.id })
    a.parent_id = b.id
    expect(cariFolder(b, peta(a, b))).toBeNull()
  })
})

describe('bangunPohon: folder dan peringatan', () => {
  const jenis = new Map<number, JenisProvider>([
    [1, 'cli_claude'],
    [2, 'openai_compat']
  ])

  it('chat openai_compat tanpa folder diberi peringatan, chat Claude tidak', () => {
    const grup = node({ nama: 'G' })
    const glm = node({ nama: 'GLM', jenis: 'chat', parent_id: grup.id })
    const claude = node({ nama: 'Claude', jenis: 'chat', parent_id: grup.id })
    const kartu = ratakanKartu(
      bangunPohon([grup, glm, claude], [sesi(glm.id, 2), sesi(claude.id, 1)], jenis)
    )
    const per = new Map(kartu.map((k) => [k.node.id, k]))
    expect(per.get(glm.id)?.perluFolder).toBe(true)
    expect(per.get(claude.id)?.perluFolder).toBe(false)
  })

  it('peringatan hilang begitu folder diwarisi dari grup', () => {
    const grup = node({ nama: 'G', folder_kerja: 'D:/kerja' })
    const glm = node({ nama: 'GLM', jenis: 'chat', parent_id: grup.id })
    const kartu = ratakanKartu(bangunPohon([grup, glm], [sesi(glm.id, 2)], jenis))
    const chat = kartu.find((k) => k.node.id === glm.id)
    expect(chat?.perluFolder).toBe(false)
    expect(chat?.folder?.asal).toBe('warisan')
  })

  it('chat tanpa sesi belum diberi peringatan (provider belum dipilih)', () => {
    const chat = node({ nama: 'Baru', jenis: 'chat' })
    expect(bangunPohon([chat], [], jenis)[0].perluFolder).toBe(false)
  })

  it('folder terkunci hanya untuk chat yang sudah punya sesi dan folder (K-53)', () => {
    const grup = node({ nama: 'G', folder_kerja: 'D:/kerja' })
    const jalan = node({ nama: 'Jalan', jenis: 'chat', parent_id: grup.id })
    const baru = node({ nama: 'Baru', jenis: 'chat', parent_id: grup.id })
    const tanpa = node({ nama: 'Tanpa', jenis: 'chat' })
    const kartu = ratakanKartu(
      bangunPohon([grup, jalan, baru, tanpa], [sesi(jalan.id, 1), sesi(tanpa.id, 2)], jenis)
    )
    const per = new Map(kartu.map((k) => [k.node.id, k]))
    expect(per.get(jalan.id)?.folderKunci).toBe(true)
    expect(per.get(baru.id)?.folderKunci).toBe(false)
    expect(per.get(tanpa.id)?.folderKunci).toBe(false)
    expect(per.get(grup.id)?.folderKunci).toBe(false)
  })
})

describe('tinggi kartu dengan baris info', () => {
  const jenis = new Map<number, JenisProvider>([[2, 'openai_compat']])

  it('tanpa folder dan tanpa peringatan, kartu tetap punya baris bawah untuk ikon aksi', () => {
    const chat = node({ nama: 'Chat', jenis: 'chat' })
    const k = bangunPohon([chat], [], jenis)[0]
    expect(adaBarisInfo(k)).toBe(true)
    expect(ukuranKartu(k)).toEqual({ w: 300, h: 72 })
  })

  it('chat satu baris nama tanpa ringkasan: 72 px', () => {
    const chat = node({ nama: 'Chat', jenis: 'chat', folder_kerja: 'D:/kerja' })
    expect(ukuranKartu(bangunPohon([chat], [], jenis)[0]).h).toBe(72)
  })

  it('grup dengan folder lebih tinggi 24 px, juga saat dilipat', () => {
    const akar = node({ nama: 'Akar' })
    const grup = node({ nama: 'G', parent_id: akar.id, folder_kerja: 'D:/kerja' })
    const anak = node({ nama: 'C', jenis: 'chat', parent_id: grup.id })
    const k = ratakanKartu(bangunPohon([akar, grup, anak], []))[1]
    expect(ukuranKartu(k).h).toBe(48 + 24)
    expect(ukuranKartu({ ...k, dilipat: true }).h).toBe(136 + 24)
  })
})

describe('lebar kartu dengan baris info', () => {
  it('setiap grup minimal selebar 300 karena baris bawah memuat ikon aksi', () => {
    const akar = node({ nama: 'Akar' })
    const biasa = node({ nama: 'Kecil', parent_id: akar.id })
    const berfolder = node({ nama: 'Kecil', parent_id: akar.id, folder_kerja: 'D:/kerja' })
    const kartu = ratakanKartu(bangunPohon([akar, biasa, berfolder], []))
    const per = new Map(kartu.map((k) => [k.node.id, k]))
    expect(ukuranKartu(per.get(biasa.id)!).w).toBe(300)
    expect(ukuranKartu(per.get(berfolder.id)!).w).toBe(300)
  })

  it('grup yang sudah lebih lebar dari 270 tidak dikecilkan', () => {
    const akar = node({
      nama: 'Nama grup yang sangat panjang sekali di sini',
      folder_kerja: 'D:/kerja'
    })
    const k = bangunPohon([akar], [])[0]
    expect(ukuranKartu(k).w).toBeGreaterThan(270)
  })
})
