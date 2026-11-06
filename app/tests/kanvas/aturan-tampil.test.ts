/** Uji aturan tampil K-16: beres disembunyikan, batas per grup, kartu "+N lainnya". */
import { describe, expect, it } from 'vitest'
import type { Node, Sesi, StatusChat } from '@shared/tipe'
import { BATAS_CHAT, terapkanAturanTampil } from '../../src/renderer/kanvas/aturan-tampil'
import { bangunPohon } from '../../src/renderer/kanvas/pohon'
import { susunTataLetak, ukuranKartu } from '../../src/renderer/kanvas/tata-letak'

let seq = 1

function buatNode(parsial: Partial<Node> & Pick<Node, 'nama'>): Node {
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
    dibuat: '2026-11-04',
    diarsip: null,
    ...parsial
  }
}

function buatSesi(nodeId: number, status: StatusChat, aktif: string | null = null): Sesi {
  return {
    node_id: nodeId,
    provider_id: 1,
    model: null,
    effort: null,
    status,
    mode_izin: 'tanya_dulu',
    engine_session_id: null,
    worktree: null,
    ringkasan: null,
    biaya_usd: 0,
    aktif_terakhir: aktif
  }
}

/** Grup dengan chat berstatus tertentu; kembalikan kartu grup hasil aturan. */
function grupDengan(
  status: Array<[StatusChat, string?]>,
  opsi?: Parameters<typeof terapkanAturanTampil>[1]
) {
  const grup = buatNode({ nama: 'Grup dengan nama yang cukup panjang' })
  const chats = status.map((_, i) =>
    buatNode({ parent_id: grup.id, jenis: 'chat', nama: `c${i}`, urutan: i })
  )
  const sesi = status.map(([s, t], i) => buatSesi(chats[i].id, s, t ?? null))
  return terapkanAturanTampil(bangunPohon([grup, ...chats], sesi), opsi)[0]
}

describe('terapkanAturanTampil', () => {
  it('chat beres tidak digambar dan dihitung di chip grupnya', () => {
    const g = grupDengan([['jalan'], ['beres'], ['beres'], ['nunggu']])
    expect(g.anak.map((k) => k.status)).toEqual(['jalan', 'nunggu'])
    expect(g.beres).toBe(2)
  })

  it('tampilkanBeres menggambar yang beres dan mematikan chip', () => {
    const g = grupDengan([['jalan'], ['beres']], { tampilkanBeres: true })
    expect(g.anak).toHaveLength(2)
    expect(g.beres).toBe(0)
  })

  it('node yang diarsip tidak digambar', () => {
    const grup = buatNode({ nama: 'Grup dengan nama yang cukup panjang' })
    const c = buatNode({ parent_id: grup.id, jenis: 'chat', nama: 'lama', diarsip: '2026-10-01' })
    const hasil = terapkanAturanTampil(bangunPohon([grup, c], [buatSesi(c.id, 'beres')]))
    expect(hasil[0].anak).toEqual([])
    expect(hasil[0].beres).toBe(0)
  })

  it('maksimal 8 chat per grup, sisanya jadi satu kartu "+N lainnya"', () => {
    const g = grupDengan(Array.from({ length: 13 }, () => ['nunggu'] as [StatusChat]))
    expect(BATAS_CHAT).toBe(8)
    expect(g.anak).toHaveLength(9)
    const lain = g.anak[8]
    expect(lain.lainnya).toBe(5)
    expect(g.anak.slice(0, 8).every((k) => k.lainnya === null)).toBe(true)
  })

  it('tepat 8 chat tidak menghasilkan kartu lainnya', () => {
    const g = grupDengan(Array.from({ length: 8 }, () => ['jalan'] as [StatusChat]))
    expect(g.anak).toHaveLength(8)
    expect(g.anak.some((k) => k.lainnya !== null)).toBe(false)
  })

  it('beres tidak ikut menghitung batas', () => {
    const status: Array<[StatusChat]> = [
      ...Array.from({ length: 8 }, () => ['jalan'] as [StatusChat]),
      ['beres'],
      ['beres']
    ]
    const g = grupDengan(status)
    expect(g.anak).toHaveLength(8)
    expect(g.beres).toBe(2)
  })

  it('urutan: butuh_kamu → kendala → jalan → nunggu, lalu yang terakhir bergerak', () => {
    const g = grupDengan([
      ['nunggu', '2026-11-04T10:00'],
      ['jalan', '2026-11-04T09:00'],
      ['jalan', '2026-11-04T11:00'],
      ['kendala'],
      ['butuh_kamu']
    ])
    expect(g.anak.map((k) => [k.status, k.aktifTerakhir])).toEqual([
      ['butuh_kamu', null],
      ['kendala', null],
      ['jalan', '2026-11-04T11:00'],
      ['jalan', '2026-11-04T09:00'],
      ['nunggu', '2026-11-04T10:00']
    ])
  })

  it('yang terpotong adalah chat paling tidak penting', () => {
    const status: Array<[StatusChat]> = [
      ...Array.from({ length: 8 }, () => ['nunggu'] as [StatusChat]),
      ['butuh_kamu']
    ]
    const g = grupDengan(status)
    expect(g.anak[0].status).toBe('butuh_kamu')
    expect(g.anak[8].lainnya).toBe(1)
  })

  it('grup anak tetap digambar, di depan chat, dan dihitung batasnya sendiri', () => {
    const luar = buatNode({ nama: 'Luar' })
    const chat = buatNode({ parent_id: luar.id, jenis: 'chat', nama: 'C', urutan: 0 })
    const dalam = buatNode({ parent_id: luar.id, nama: 'Dalam', urutan: 1 })
    const dalamChat = buatNode({ parent_id: dalam.id, jenis: 'chat', nama: 'D' })
    const hasil = terapkanAturanTampil(
      bangunPohon(
        [luar, chat, dalam, dalamChat],
        [buatSesi(chat.id, 'jalan'), buatSesi(dalamChat.id, 'beres')]
      )
    )
    expect(hasil[0].anak.map((k) => k.node.nama)).toEqual(['Dalam', 'C'])
    expect(hasil[0].anak[0].beres).toBe(1)
    expect(hasil[0].hitung).toEqual({ jalan: 1, beres: 1 })
  })

  it('tidak mengubah hutan asli', () => {
    const grup = buatNode({ nama: 'Grup dengan nama yang cukup panjang' })
    const c = buatNode({ parent_id: grup.id, jenis: 'chat', nama: 'c' })
    const hutan = bangunPohon([grup, c], [buatSesi(c.id, 'beres')])
    terapkanAturanTampil(hutan)
    expect(hutan[0].anak).toHaveLength(1)
    expect(hutan[0].beres).toBe(0)
  })
})

describe('tata letak dengan kartu lainnya & chip', () => {
  it('kartu lainnya berukuran 270×44 dan tersambung ke grupnya', () => {
    const g = grupDengan(Array.from({ length: 10 }, () => ['jalan'] as [StatusChat]))
    const tata = susunTataLetak([g])
    const lain = g.anak[8]
    expect(ukuranKartu(lain)).toEqual({ w: 270, h: 44 })
    expect(tata.kotak.has(lain.node.id)).toBe(true)
    expect(tata.sambungan).toContainEqual([g.node.id, lain.node.id])
  })

  it('chip beres tidak mengubah lebar kartu (lebar tidak mengikuti isi lagi, T-092)', () => {
    const tanpa = grupDengan([['jalan']])
    const dengan = grupDengan([['jalan'], ['beres']])
    expect(ukuranKartu(dengan).w - ukuranKartu(tanpa).w).toBe(0)
  })
})

describe('grup dilipat (T-024)', () => {
  /** Akar → grup anak (dilipat atau tidak) → dua chat + satu chat arsip. */
  function pohonLipat(dilipat: number) {
    const akar = buatNode({ nama: 'Akar' })
    const grup = buatNode({ nama: 'Kerjaan Rumah', parent_id: akar.id, dilipat })
    const c1 = buatNode({ parent_id: grup.id, jenis: 'chat', nama: 'a', urutan: 1 })
    const c2 = buatNode({ parent_id: grup.id, jenis: 'chat', nama: 'b', urutan: 2 })
    const lama = buatNode({
      parent_id: grup.id,
      jenis: 'chat',
      nama: 'lama',
      diarsip: '2026-10-01'
    })
    const sesi = [c1, c2, lama].map((c) => buatSesi(c.id, 'jalan'))
    const hasil = terapkanAturanTampil(bangunPohon([akar, grup, c1, c2, lama], sesi))
    return { akar: hasil[0], grup: hasil[0].anak[0] }
  }

  it('grup dilipat: anak dikosongkan, isinya jadi pratinjau, chat dihitung tanpa arsip', () => {
    const { grup } = pohonLipat(1)
    expect(grup.dilipat).toBe(true)
    expect(grup.anak).toEqual([])
    expect(grup.pratinjau).toHaveLength(2)
    expect(grup.jumlahChat).toBe(2)
  })

  it('grup tidak dilipat tetap menggambar anaknya', () => {
    const { grup } = pohonLipat(0)
    expect(grup.dilipat).toBe(false)
    expect(grup.anak).toHaveLength(2)
    expect(grup.pratinjau).toEqual([])
  })

  it('akar tidak bisa dilipat walau kolomnya 1', () => {
    const akar = buatNode({ nama: 'Akar', dilipat: 1 })
    const c = buatNode({ parent_id: akar.id, jenis: 'chat', nama: 'a' })
    const [hasil] = terapkanAturanTampil(bangunPohon([akar, c], [buatSesi(c.id, 'jalan')]))
    expect(hasil.dilipat).toBe(false)
    expect(hasil.anak).toHaveLength(1)
  })

  it('grup kosong yang dilipat tampil biasa', () => {
    const akar = buatNode({ nama: 'Akar' })
    const kosong = buatNode({ nama: 'Kosong', parent_id: akar.id, dilipat: 1 })
    const [hasil] = terapkanAturanTampil(bangunPohon([akar, kosong], []))
    expect(hasil.anak[0].dilipat).toBe(false)
  })

  it('grup dilipat berukuran 160 tinggi (136 + baris aksi) dan tidak punya garis ke anak', () => {
    const { akar, grup } = pohonLipat(1)
    expect(ukuranKartu(grup).h).toBe(160)
    expect(ukuranKartu(grup).w).toBeGreaterThanOrEqual(250)
    const tata = susunTataLetak([akar])
    expect(tata.kotak.size).toBe(2)
    expect(tata.sambungan).toEqual([[akar.node.id, grup.node.id]])
  })

  it('pratinjau bisa ditata sendiri sebagai pohon mini', () => {
    const { grup } = pohonLipat(1)
    const mini = susunTataLetak([{ ...grup, dilipat: false, anak: grup.pratinjau }])
    expect(mini.kotak.size).toBe(3)
    expect(mini.lebar).toBeGreaterThan(0)
  })
})

describe('saringan kanvas (T-026)', () => {
  /** Dua grup bersaudara: A punya satu chat (bisa dibintangi), B punya chat berstatus bebas. */
  function duaGrup(bintangDiA: boolean, statusB: StatusChat[] = ['nunggu']) {
    const a = buatNode({ nama: 'Grup A' })
    const ca = buatNode({ parent_id: a.id, jenis: 'chat', nama: 'a1', bintang: bintangDiA ? 1 : 0 })
    const b = buatNode({ nama: 'Grup B' })
    const cb = statusB.map((_, i) =>
      buatNode({ parent_id: b.id, jenis: 'chat', nama: `b${i}`, urutan: i })
    )
    const sesi = [buatSesi(ca.id, 'nunggu'), ...cb.map((n, i) => buatSesi(n.id, statusB[i]))]
    return bangunPohon([a, ca, b, ...cb], sesi)
  }

  it('fokus hari ini hanya menggambar cabang yang punya bintang', () => {
    const hutan = terapkanAturanTampil(duaGrup(true), { fokus: true })
    expect(hutan.map((k) => k.node.nama)).toEqual(['Grup A'])
  })

  it('tanpa bintang sama sekali, fokus hari ini mengosongkan kanvas', () => {
    expect(terapkanAturanTampil(duaGrup(false), { fokus: true })).toEqual([])
  })

  it('butuh kamu hanya menggambar grup yang punya chat butuh_kamu', () => {
    const hutan = terapkanAturanTampil(duaGrup(false, ['butuh_kamu', 'jalan']), {
      hanyaButuhKamu: true
    })
    expect(hutan.map((k) => k.node.nama)).toEqual(['Grup B'])
    expect(hutan[0].anak.map((k) => k.status)).toEqual(['butuh_kamu'])
  })

  it('grup berbintang tetap tampil walau anaknya tidak berbintang', () => {
    const a = buatNode({ nama: 'Grup A', bintang: 1 })
    const c = buatNode({ parent_id: a.id, jenis: 'chat', nama: 'a1' })
    const hutan = terapkanAturanTampil(bangunPohon([a, c], [buatSesi(c.id, 'nunggu')]), {
      fokus: true
    })
    expect(hutan).toHaveLength(1)
    expect(hutan[0].anak).toEqual([])
  })
})
