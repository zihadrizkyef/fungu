/** Uji pembangun pohon tampilan dan tata letak kanvas (murni, tanpa DB). */
import { describe, expect, it } from 'vitest'
import type { Node, Sesi, StatusChat } from '@shared/tipe'
import { bangunPohon, ratakanKartu, WARNA_STATUS } from '../../src/renderer/kanvas/pohon'
import { jalurKurva, susunTataLetak, ukuranKartu } from '../../src/renderer/kanvas/tata-letak'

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

function buatSesi(nodeId: number, status: StatusChat, ringkasan: string | null = null): Sesi {
  return {
    node_id: nodeId,
    provider_id: 1,
    model: null,
    effort: null,
    status,
    mode_izin: 'tanya_dulu',
    engine_session_id: null,
    worktree: null,
    ringkasan,
    biaya_usd: 0,
    aktif_terakhir: null
  }
}

describe('bangunPohon', () => {
  it('menyusun hierarki dari daftar datar dan menjaga urutan anak', () => {
    const induk = buatNode({ nama: 'Kantor' })
    const a = buatNode({ parent_id: induk.id, jenis: 'chat', nama: 'A', urutan: 1 })
    const b = buatNode({ parent_id: induk.id, jenis: 'chat', nama: 'B', urutan: 0 })
    const hutan = bangunPohon([induk, a, b], [])
    expect(hutan).toHaveLength(1)
    expect(hutan[0].node.id).toBe(induk.id)
    expect(hutan[0].anak.map((k) => k.node.nama)).toEqual(['B', 'A'])
  })

  it('mengisi status & ringkasan chat dari sesi, dan membiarkan grup kosong', () => {
    const grup = buatNode({ nama: 'G' })
    const chat = buatNode({ parent_id: grup.id, jenis: 'chat', nama: 'C' })
    const hutan = bangunPohon([grup, chat], [buatSesi(chat.id, 'jalan', 'Lagi usaha')])
    const kartuChat = hutan[0].anak[0]
    expect(kartuChat.status).toBe('jalan')
    expect(kartuChat.ringkasan).toBe('Lagi usaha')
    expect(hutan[0].status).toBeNull()
  })

  it('chat tanpa baris sesi tetap tampil tanpa status', () => {
    const chat = buatNode({ jenis: 'chat', nama: 'C' })
    const hutan = bangunPohon([chat], [])
    expect(hutan[0].status).toBeNull()
    expect(hutan[0].ringkasan).toBeNull()
  })

  it('warna chat diwarisi dari induk terdekat yang punya warna', () => {
    const luar = buatNode({ nama: 'Luar', warna: '#ff0000' })
    const dalam = buatNode({ parent_id: luar.id, nama: 'Dalam' })
    const chat = buatNode({ parent_id: dalam.id, jenis: 'chat', nama: 'C' })
    const yatim = buatNode({ jenis: 'chat', nama: 'Y' })
    const hutan = bangunPohon([luar, dalam, chat, yatim], [])
    expect(hutan[0].warna).toBe('#ff0000')
    expect(hutan[0].anak[0].warna).toBe('#ff0000')
    expect(hutan[0].anak[0].anak[0].warna).toBe('#ff0000')
    expect(hutan[1].warna).toBe('#999999')
  })

  it('menghitung chat per status di bawah grup sedalam apa pun', () => {
    const luar = buatNode({ nama: 'Luar' })
    const dalam = buatNode({ parent_id: luar.id, nama: 'Dalam' })
    const c1 = buatNode({ parent_id: luar.id, jenis: 'chat', nama: 'C1' })
    const c2 = buatNode({ parent_id: dalam.id, jenis: 'chat', nama: 'C2' })
    const c3 = buatNode({ parent_id: dalam.id, jenis: 'chat', nama: 'C3' })
    const sesi = [
      buatSesi(c1.id, 'jalan'),
      buatSesi(c2.id, 'butuh_kamu'),
      buatSesi(c3.id, 'butuh_kamu')
    ]
    const hutan = bangunPohon([luar, dalam, c1, c2, c3], sesi)
    expect(hutan[0].hitung).toEqual({ jalan: 1, butuh_kamu: 2 })
    expect(hutan[0].anak[0].hitung).toEqual({ butuh_kamu: 2 })
  })
})

describe('ratakanKartu', () => {
  it('mengeluarkan semua kartu depth-first tanpa duplikat', () => {
    const a = buatNode({ nama: 'A' })
    const b = buatNode({ parent_id: a.id, nama: 'B' })
    const c = buatNode({ parent_id: b.id, jenis: 'chat', nama: 'C' })
    const hutan = bangunPohon([a, b, c], [])
    expect(ratakanKartu(hutan).map((k) => k.node.nama)).toEqual(['A', 'B', 'C'])
  })
})

describe('ukuranKartu', () => {
  it('semua kartu mulai selebar 300 px, nama panjang menambah tinggi (T-092)', () => {
    const chat = buatNode({ jenis: 'chat', nama: 'apa saja' })
    expect(ukuranKartu(bangunPohon([chat], [])[0])).toEqual({ w: 300, h: 72 })

    const pendek = buatNode({ nama: 'ab' })
    const panjang = buatNode({ nama: 'x'.repeat(40) })
    const hutan = bangunPohon([pendek, panjang], [])
    expect(ukuranKartu(hutan[0]).w).toBe(300)
    expect(ukuranKartu(hutan[1]).w).toBe(300)
    expect(ukuranKartu(hutan[1]).h).toBeGreaterThan(ukuranKartu(hutan[0]).h)
    expect(ukuranKartu(hutan[0]).h).toBe(72)
  })
})

describe('susunTataLetak', () => {
  it('menaruh anak di kanan induk dan induk di tengah vertikal anak', () => {
    const grup = buatNode({ nama: 'Grup' })
    const c1 = buatNode({ parent_id: grup.id, jenis: 'chat', nama: 'Satu' })
    const c2 = buatNode({ parent_id: grup.id, jenis: 'chat', nama: 'Dua' })
    const tata = susunTataLetak(bangunPohon([grup, c1, c2], []))

    const induk = tata.kotak.get(grup.id)!
    const anak1 = tata.kotak.get(c1.id)!
    const anak2 = tata.kotak.get(c2.id)!
    expect(anak1.x).toBe(induk.x + induk.w + 80)
    expect(anak2.x).toBe(anak1.x)
    expect(anak2.y).toBe(anak1.y + 72 + 18)
    const tengahInduk = induk.y + induk.h / 2
    const tengahAnak = (anak1.y + anak1.h / 2 + anak2.y + anak2.h / 2) / 2
    expect(tengahInduk).toBeCloseTo(tengahAnak)
    expect(tata.sambungan).toEqual([
      [grup.id, c1.id],
      [grup.id, c2.id]
    ])
  })

  it('hutan: cabang paling atas tersusun ke bawah dengan jarak ekstra', () => {
    const g1 = buatNode({ nama: 'Pertama' })
    const g2 = buatNode({ nama: 'Kedua' })
    const tata = susunTataLetak(bangunPohon([g1, g2], []))
    const kotak1 = tata.kotak.get(g1.id)!
    const kotak2 = tata.kotak.get(g2.id)!
    // Daun tunggal menggeser y sebesar h + JARAK_Y, lalu cabang menambah 24.
    expect(kotak2.y).toBe(kotak1.y + kotak1.h + 18 + 24)
    expect(tata.sambungan).toEqual([])
  })

  it('jalurKurva berangkat dari tepi kanan induk dan berhenti sebelum tepi kiri anak', () => {
    const a = { x: 0, y: 0, w: 200, h: 48 }
    const b = { x: 280, y: 100, w: 270, h: 74 }
    const jalur = jalurKurva(a, b)
    expect(jalur.startsWith('M200,24')).toBe(true)
    expect(jalur.endsWith('274,137')).toBe(true)
    expect(jalur).toMatch(/^M\d+,0?24 C/)
  })
})

describe('WARNA_STATUS', () => {
  it('memakai variabel warna tema untuk semua status', () => {
    for (const warna of Object.values(WARNA_STATUS)) {
      expect(warna).toMatch(/^var\(--/)
    }
  })
})

describe('ukuran kartu diatur user (T-092)', () => {
  it('lebar dan tinggi tersimpan dipakai; tinggi tidak kurang dari isi', () => {
    const lebar = buatNode({ nama: 'ab', lebar: 420, tinggi: 200 })
    expect(ukuranKartu(bangunPohon([lebar], [])[0])).toEqual({ w: 420, h: 200 })
    const sempit = buatNode({
      nama: 'Nama grup yang cukup panjang untuk turun baris',
      lebar: 200,
      tinggi: 40
    })
    const k = ukuranKartu(bangunPohon([sempit], [])[0])
    expect(k.w).toBe(200)
    expect(k.h).toBeGreaterThan(72)
  })
})
