/** Uji logika murni kelola node (T-023). */
import { describe, expect, it } from 'vitest'
import type { Node } from '@shared/tipe'
import {
  bisaJadiChat,
  daftarTujuan,
  hitungIsi,
  idTurunan,
  namaBawaan,
  namaValid,
  potongTengah,
  tanpaTurunan
} from '../../src/renderer/kanvas/kelola-node'

function n(id: number, parent_id: number | null, jenis: Node['jenis'], urutan = 0): Node {
  return {
    id,
    parent_id,
    jenis,
    nama: `n${id}`,
    ikon: null,
    warna: null,
    folder_kerja: null,
    bintang: 0,
    dilipat: 0,
    urutan,
    geser_x: 0,
    geser_y: 0,
    lebar: null,
    tinggi: null,
    dibuat: '2026-11-04',
    diarsip: null
  }
}

/** 1 ─ 2 ─ 4 ─ (5 chat, 6 chat); 1 ─ 3 grup ─ 7 chat; 1 ─ 8 chat */
const semua = [
  n(1, null, 'grup'),
  n(2, 1, 'grup', 0),
  n(3, 1, 'grup', 1),
  n(4, 2, 'grup'),
  n(5, 4, 'chat', 0),
  n(6, 4, 'chat', 1),
  n(7, 3, 'chat'),
  n(8, 1, 'chat', 2)
]

describe('namaBawaan & namaValid', () => {
  it('nama bawaan menurut jenis', () => {
    expect(namaBawaan('chat')).toBe('Chat baru')
    expect(namaBawaan('grup')).toBe('Grup baru')
  })

  it('merapikan spasi, menolak kosong dan terlalu panjang', () => {
    expect(namaValid('  Olsera POS  ')).toBe('Olsera POS')
    expect(namaValid('   ')).toBeNull()
    expect(namaValid('x'.repeat(201))).toBeNull()
    expect(namaValid('x'.repeat(200))).not.toBeNull()
  })
})

describe('idTurunan & hitungIsi', () => {
  it('mengumpulkan node dan semua turunannya', () => {
    expect([...idTurunan(semua, 2)].sort()).toEqual([2, 4, 5, 6])
    expect([...idTurunan(semua, 7)]).toEqual([7])
  })

  it('menghitung grup dan chat di dalam, tanpa node itu sendiri', () => {
    expect(hitungIsi(semua, 1)).toEqual({ grup: 3, chat: 4 })
    expect(hitungIsi(semua, 2)).toEqual({ grup: 1, chat: 2 })
    expect(hitungIsi(semua, 5)).toEqual({ grup: 0, chat: 0 })
  })
})

describe('daftarTujuan', () => {
  it('hanya grup, depth-first, dengan kedalaman', () => {
    const d = daftarTujuan(semua, 5)
    expect(d.map((b) => [b.node.id, b.kedalaman])).toEqual([
      [1, 0],
      [2, 1],
      [4, 2],
      [3, 1]
    ])
  })

  it('menandai induk sekarang', () => {
    const d = daftarTujuan(semua, 5)
    expect(d.filter((b) => b.sekarang).map((b) => b.node.id)).toEqual([4])
  })

  it('memindah grup menonaktifkan dirinya dan turunannya', () => {
    const d = daftarTujuan(semua, 2)
    expect(d.filter((b) => b.nonaktif).map((b) => b.node.id)).toEqual([2, 4])
    expect(d.find((b) => b.node.id === 3)?.nonaktif).toBe(false)
  })
})

describe('bisaJadiChat (T-073)', () => {
  it('grup tanpa isi boleh jadi chat', () => {
    expect(bisaJadiChat(semua, 3)).toBe(false) // punya anak (7)
    expect(bisaJadiChat([...semua, n(9, null, 'grup')], 9)).toBe(true)
  })

  it('grup berisi dan chat tidak bisa jadi chat', () => {
    expect(bisaJadiChat(semua, 1)).toBe(false)
    expect(bisaJadiChat(semua, 5)).toBe(false)
  })

  it('id yang tidak ada dianggap tidak bisa', () => {
    expect(bisaJadiChat(semua, 99)).toBe(false)
  })
})

describe('tanpaTurunan', () => {
  it('membuang node dan turunannya', () => {
    expect(tanpaTurunan(semua, 2).map((x) => x.id)).toEqual([1, 3, 7, 8])
  })
})

describe('potongTengah (T-090)', () => {
  it('teks yang muat dikembalikan apa adanya', () => {
    expect(potongTengah('olsera', 12)).toBe('olsera')
  })
  it('memotong di tengah dan menjaga awal serta akhir', () => {
    expect(potongTengah('olsera-pos-backend-service', 12)).toBe('olsera…rvice')
    expect(potongTengah('olsera-pos-frontend', 12)).toBe('olsera…ntend')
  })
  it('hasilnya tidak lebih panjang dari batas', () => {
    expect(potongTengah('abcdefghijklmnop', 9)).toHaveLength(9)
  })
})
