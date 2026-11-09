/** Uji penanda draf di kanvas (T-161): peta draf, hitung grup, teks baris dan caption. */
import { describe, expect, it } from 'vitest'
import type { Node } from '@shared/tipe'
import { drafUntukDisimpan } from '../../src/renderer/chat/komposer'
import {
  captionGrupDraf,
  hitungPunyaDraf,
  idDariKunci,
  petaDraf,
  teksBarisDraf
} from '../../src/renderer/kanvas/draf-kanvas'

const SEKARANG = 1_800_000_000_000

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
    dibuat: '2026-11-10',
    diarsip: null,
    ...parsial
  }
}

describe('idDariKunci', () => {
  it('mengambil id chat dari kunci draf, menolak kunci lain', () => {
    expect(idDariKunci('fungu:draf:12')).toBe(12)
    expect(idDariKunci('fungu:riwayat:12')).toBeNull()
    expect(idDariKunci('fungu:draf:')).toBeNull()
    expect(idDariKunci('fungu:draf:abc')).toBeNull()
    expect(idDariKunci('fungu:draf:-3')).toBeNull()
  })
})

describe('petaDraf', () => {
  it('mengambil waktu draf yang sah dan membuang yang rusak/kedaluwarsa', () => {
    const entri = [
      { kunci: 'fungu:draf:1', isi: drafUntukDisimpan('halo', SEKARANG - 300_000) },
      { kunci: 'fungu:draf:2', isi: '{' }, // rusak
      { kunci: 'fungu:draf:3', isi: drafUntukDisimpan(' ', SEKARANG) }, // kosong
      { kunci: 'fungu:riwayat:1', isi: drafUntukDisimpan('bukan draf', SEKARANG) }
    ]
    const peta = petaDraf(entri, SEKARANG)
    expect(peta.size).toBe(1)
    expect(peta.get(1)).toBe(SEKARANG - 300_000)
  })
})

describe('hitungPunyaDraf', () => {
  it('menghitung chat berdraf sedalam apa pun, tanpa yang diarsip', () => {
    const grup = buatNode({ nama: 'Akar' })
    const sub = buatNode({ nama: 'Dalam', parent_id: grup.id })
    const chat1 = buatNode({ nama: 'c1', parent_id: grup.id, jenis: 'chat' })
    const chat2 = buatNode({ nama: 'c2', parent_id: sub.id, jenis: 'chat' })
    const arsip = buatNode({
      nama: 'c3',
      parent_id: sub.id,
      jenis: 'chat',
      diarsip: '2026-11-09'
    })
    const peta = hitungPunyaDraf([grup, sub, chat1, chat2, arsip], new Set([chat2.id, arsip.id]))
    expect(peta.get(grup.id)).toBe(1)
    expect(peta.get(sub.id)).toBe(1)
    expect(peta.get(chat1.id)).toBe(0)
    expect(peta.get(chat2.id)).toBe(1)
  })

  it('tanpa draf sama sekali = semua nol', () => {
    const grup = buatNode({ nama: 'Akar' })
    const chat = buatNode({ nama: 'c', parent_id: grup.id, jenis: 'chat' })
    const peta = hitungPunyaDraf([grup, chat], new Set())
    expect(peta.get(grup.id)).toBe(0)
    expect(peta.get(chat.id)).toBe(0)
  })
})

describe('teksBarisDraf', () => {
  it('menyebut kapan draf terakhir disentuh', () => {
    expect(teksBarisDraf(SEKARANG - 5 * 60_000, SEKARANG)).toBe('Draf tersimpan · 5 mnt lalu')
    expect(teksBarisDraf(SEKARANG, SEKARANG)).toBe('Draf tersimpan · baru saja')
  })
})

describe('captionGrupDraf', () => {
  it('caption polos tanpa draf, ditambah hitungan kalau ada', () => {
    expect(captionGrupDraf(2, 0)).toBe('2 chat di dalam')
    expect(captionGrupDraf(2, 1)).toBe('2 chat di dalam · 1 punya draf')
    expect(captionGrupDraf(12, 3)).toBe('12 chat di dalam · 3 punya draf')
  })
})
