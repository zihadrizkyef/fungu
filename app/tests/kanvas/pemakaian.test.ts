/** Uji pemformat dan penjumlahan pemakaian di kanvas (T-051). Murni, tanpa DOM. */
import { describe, expect, it } from 'vitest'
import type { Node, PemakaianNode } from '@shared/tipe'
import {
  formatToken,
  formatUsd,
  jendelaUtama,
  jumlahkanPemakaian,
  labelReset,
  levelKuota,
  pemakaianKartu,
  sisaWaktu
} from '../../src/renderer/kanvas/pemakaian'
import { bangunPohon, ratakanKartu } from '../../src/renderer/kanvas/pohon'
import { adaBarisInfo, ukuranKartu } from '../../src/renderer/kanvas/tata-letak'

let seq = 2000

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

const pakai = (biaya: number, token: number, hariIni = 0): PemakaianNode => ({
  biaya,
  token,
  biayaHariIni: hariIni,
  biayaTerakhir: 0
})

describe('formatUsd', () => {
  it('memakai koma desimal dan dua angka', () => {
    expect(formatUsd(0.42)).toBe('$0,42')
    expect(formatUsd(3.1)).toBe('$3,10')
    expect(formatUsd(1234.5)).toBe('$1.234,50')
  })

  it('biaya di bawah satu sen tidak tampak seperti nol', () => {
    expect(formatUsd(0.004)).toBe('<$0,01')
    expect(formatUsd(0)).toBe('$0,00')
  })
})

describe('formatToken', () => {
  it('menyingkat ribuan dan jutaan', () => {
    expect(formatToken(850)).toBe('850')
    expect(formatToken(12_400)).toBe('12,4rb')
    expect(formatToken(124_000)).toBe('124rb')
    expect(formatToken(1_200_000)).toBe('1,2jt')
  })
})

describe('jumlahkanPemakaian', () => {
  it('menjumlah yang ada dan melewati null', () => {
    const j = jumlahkanPemakaian([
      { biaya: 1, token: 10, biayaHariIni: 0.5 },
      null,
      { biaya: 2, token: 5, biayaHariIni: 0 }
    ])
    expect(j).toEqual({ biaya: 3, token: 15, biayaHariIni: 0.5 })
  })

  it('null bila tidak ada satu pun', () => {
    expect(jumlahkanPemakaian([null, null])).toBeNull()
    expect(jumlahkanPemakaian([])).toBeNull()
  })
})

describe('pemakaianKartu', () => {
  it('null bila belum ada biaya maupun token', () => {
    expect(pemakaianKartu(undefined)).toBeNull()
    expect(pemakaianKartu(pakai(0, 0))).toBeNull()
  })
  it('chat tanpa harga tetap punya pemakaian bila ada token', () => {
    expect(pemakaianKartu(pakai(0, 900))).toEqual({ biaya: 0, token: 900, biayaHariIni: 0 })
  })
})

describe('levelKuota', () => {
  it('hijau, kuning mulai 80%, merah saat habis', () => {
    expect(levelKuota(38, 'allowed')).toBe('aman')
    expect(levelKuota(79, 'allowed')).toBe('aman')
    expect(levelKuota(80, 'allowed')).toBe('hati')
    expect(levelKuota(100, 'allowed')).toBe('habis')
    expect(levelKuota(50, 'rejected')).toBe('habis')
  })
})

describe('jendelaUtama', () => {
  const j = (persen: number): { persen: number; reset: null } => ({ persen, reset: null })
  it('memilih jendela dengan pemakaian tertinggi', () => {
    const k = { status: 'allowed', limaJam: j(16), tujuhHari: j(74), diperbarui: 'x' }
    expect(jendelaUtama(k)?.nama).toBe('7 hari')
    expect(jendelaUtama({ ...k, limaJam: j(90) })?.nama).toBe('5 jam')
  })
  it('memakai satu-satunya jendela yang ada, atau null bila tidak ada', () => {
    const dasar = { status: 'allowed', diperbarui: 'x' }
    expect(jendelaUtama({ ...dasar, limaJam: null, tujuhHari: j(10) })?.nama).toBe('7 hari')
    expect(jendelaUtama({ ...dasar, limaJam: null, tujuhHari: null })).toBeNull()
  })
})

describe('sisaWaktu dan labelReset', () => {
  const sekarang = new Date(2026, 10, 5, 13, 18, 0)

  it('menulis jam dan menit sisa', () => {
    expect(sisaWaktu(new Date(2026, 10, 5, 14, 30, 0).toISOString(), sekarang)).toBe(
      '1 jam 12 menit lagi'
    )
    expect(sisaWaktu(new Date(2026, 10, 5, 14, 18, 0).toISOString(), sekarang)).toBe('1 jam lagi')
    expect(sisaWaktu(new Date(2026, 10, 5, 14, 3, 0).toISOString(), sekarang)).toBe('45 menit lagi')
    expect(sisaWaktu(new Date(2026, 10, 7, 13, 18, 0).toISOString(), sekarang)).toBe('2 hari lagi')
  })

  it('kosong bila sudah lewat atau tidak diketahui', () => {
    expect(sisaWaktu(new Date(2026, 10, 5, 12, 0, 0).toISOString(), sekarang)).toBe('')
    expect(sisaWaktu(null, sekarang)).toBe('')
    expect(sisaWaktu('bukan tanggal', sekarang)).toBe('')
  })

  it('label reset: hanya jam pada hari yang sama, ada nama hari bila lain hari', () => {
    expect(labelReset(new Date(2026, 10, 5, 14, 30, 0).toISOString(), sekarang)).toBe('reset 14.30')
    expect(labelReset(new Date(2026, 10, 7, 9, 5, 0).toISOString(), sekarang)).toMatch(
      /^reset \S+ 09\.05$/
    )
    expect(labelReset(null, sekarang)).toBe('')
  })
})

describe('bangunPohon: pemakaian di kartu', () => {
  it('chat memakai angkanya sendiri, grup menjumlah seluruh cabang termasuk yang bersarang', () => {
    const akar = node({ nama: 'Akar' })
    const sub = node({ nama: 'Sub', parent_id: akar.id })
    const a = node({ nama: 'A', jenis: 'chat', parent_id: akar.id })
    const b = node({ nama: 'B', jenis: 'chat', parent_id: sub.id })
    const c = node({ nama: 'C', jenis: 'chat', parent_id: sub.id })
    const kartu = ratakanKartu(
      bangunPohon([akar, sub, a, b, c], [], new Map(), {
        [a.id]: pakai(1, 100, 0.5),
        [b.id]: pakai(2, 200),
        [c.id]: pakai(0, 50)
      })
    )
    const per = new Map(kartu.map((k) => [k.node.id, k]))
    expect(per.get(a.id)?.pemakaian).toEqual({ biaya: 1, token: 100, biayaHariIni: 0.5 })
    expect(per.get(sub.id)?.pemakaian).toEqual({ biaya: 2, token: 250, biayaHariIni: 0 })
    expect(per.get(akar.id)?.pemakaian).toEqual({ biaya: 3, token: 350, biayaHariIni: 0.5 })
  })

  it('grup tanpa pemakaian tetap punya baris bawah (ikon aksi)', () => {
    const akar = node({ nama: 'Akar' })
    const a = node({ nama: 'A', jenis: 'chat', parent_id: akar.id })
    const kartu = bangunPohon([akar, a], [])[0]
    expect(kartu.pemakaian).toBeNull()
    expect(adaBarisInfo(kartu)).toBe(true)
  })

  it('pemakaian saja sudah memunculkan baris info dan menambah tinggi kartu 24 px', () => {
    const chat = node({ nama: 'C', jenis: 'chat' })
    const kartu = bangunPohon([chat], [], new Map(), { [chat.id]: pakai(0.4, 10) })[0]
    expect(adaBarisInfo(kartu)).toBe(true)
    expect(ukuranKartu(kartu).h).toBe(72)
  })
})
