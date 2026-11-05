import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as repo from '../../src/main/db/node-repo'

let akar: number

beforeEach(() => {
  bukaDb(':memory:')
  akar = repo.buatNode({ jenis: 'grup', nama: 'Second Brain' }).id
})

afterEach(() => tutupDb())

describe('node-repo', () => {
  it('membuat pohon dan menghitung urutan per induk', () => {
    const a = repo.buatNode({ jenis: 'grup', nama: 'Kerjaan', parent_id: akar })
    const b = repo.buatNode({ jenis: 'chat', nama: 'Diskon', parent_id: akar })
    expect(a.urutan).toBe(0)
    expect(b.urutan).toBe(1)
    expect(repo.ambilPohon()).toHaveLength(3)
  })

  it('menolak chat sebagai induk', () => {
    const chat = repo.buatNode({ jenis: 'chat', nama: 'Ujung', parent_id: akar })
    expect(() => repo.buatNode({ jenis: 'chat', nama: 'Anak', parent_id: chat.id })).toThrow(
      /ujung/i
    )
  })

  it('menolak memindah node ke dalam keturunannya', () => {
    const anak = repo.buatNode({ jenis: 'grup', nama: 'Anak', parent_id: akar })
    expect(() => repo.pindahNode(akar, anak.id)).toThrow(/dirinya sendiri/i)
  })

  it('menghitung folder kerja warisan dari induk terdekat', () => {
    repo.ubahNode(akar, { folder_kerja: 'D:/proyek' })
    const anak = repo.buatNode({ jenis: 'grup', nama: 'Anak', parent_id: akar })
    const cucu = repo.buatNode({ jenis: 'chat', nama: 'Cucu', parent_id: anak.id })
    expect(repo.folderEfektif(cucu.id)).toBe('D:/proyek')
  })

  it('arsip menyembunyikan node tanpa menghapus', () => {
    const anak = repo.buatNode({ jenis: 'chat', nama: 'Arsip', parent_id: akar })
    repo.arsipNode(anak.id)
    expect(repo.ambilPohon()).toHaveLength(1)
    expect(repo.ambilPohon({ termasukArsip: true })).toHaveLength(2)
    repo.arsipNode(anak.id, false)
    expect(repo.ambilPohon()).toHaveLength(2)
  })

  it('hapus node ikut menghapus keturunannya', () => {
    const anak = repo.buatNode({ jenis: 'grup', nama: 'Anak', parent_id: akar })
    repo.buatNode({ jenis: 'chat', nama: 'Cucu', parent_id: anak.id })
    repo.hapusNode(akar)
    expect(repo.ambilPohon()).toHaveLength(0)
  })

  it('grup kosong bisa dijadikan chat, aman dipanggil ulang (T-073)', () => {
    const kosong = repo.buatNode({ jenis: 'grup', nama: 'Belum dipakai', parent_id: akar })
    expect(repo.jadikanChat(kosong.id).jenis).toBe('chat')
    expect(repo.jadikanChat(kosong.id).jenis).toBe('chat')
  })

  it('grup berisi ditolak jadi chat', () => {
    const isi = repo.buatNode({ jenis: 'grup', nama: 'Berisi', parent_id: akar })
    repo.buatNode({ jenis: 'chat', nama: 'Anak', parent_id: isi.id })
    expect(() => repo.jadikanChat(isi.id)).toThrow(/masih berisi/i)
    expect(repo.ambilNode(isi.id)?.jenis).toBe('grup')
  })

  it('isi yang diarsipkan tetap menghalangi jadi chat', () => {
    const isi = repo.buatNode({ jenis: 'grup', nama: 'Arsip', parent_id: akar })
    const anak = repo.buatNode({ jenis: 'chat', nama: 'Anak', parent_id: isi.id })
    repo.arsipNode(anak.id)
    expect(() => repo.jadikanChat(isi.id)).toThrow(/masih berisi/i)
  })

  it('jadikan chat menolak id yang tidak ada', () => {
    expect(() => repo.jadikanChat(9999)).toThrow(/tidak ditemukan/i)
  })
})
