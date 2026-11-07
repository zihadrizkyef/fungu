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
  it('ukuran kartu tersimpan dan bisa dikembalikan ke bawaan (T-092)', () => {
    expect(repo.ambilNode(akar)).toMatchObject({ lebar: null, tinggi: null })
    repo.ubahNode(akar, { lebar: 420, tinggi: 150 })
    expect(repo.ambilNode(akar)).toMatchObject({ lebar: 420, tinggi: 150 })
    repo.ubahNode(akar, { lebar: null, tinggi: null })
    expect(repo.ambilNode(akar)).toMatchObject({ lebar: null, tinggi: null })
  })

  it('sumber AI terakhir dicatat di grup induk dan diwarisi chat baru (T-091)', () => {
    const grup = repo.buatNode({ jenis: 'grup', nama: 'Kerjaan', parent_id: akar })
    const dalam = repo.buatNode({ jenis: 'grup', nama: 'Dalam', parent_id: grup.id })
    const chat1 = repo.buatNode({ jenis: 'chat', nama: 'A', parent_id: grup.id })
    const chat2 = repo.buatNode({ jenis: 'chat', nama: 'B', parent_id: grup.id })
    const chatDalam = repo.buatNode({ jenis: 'chat', nama: 'C', parent_id: dalam.id })
    expect(repo.ambilSumberTerakhir(chat2.id)).toBeNull()

    repo.simpanSumberTerakhir(chat1.id, { provider_id: 3, model: 'opus', effort: 'high' })
    expect(repo.ambilSumberTerakhir(chat2.id)).toEqual({
      provider_id: 3,
      model: 'opus',
      effort: 'high'
    })
    // Grup dalam belum punya catatan: ikut leluhur terdekat yang punya.
    expect(repo.ambilSumberTerakhir(chatDalam.id)?.provider_id).toBe(3)
    // Pilihan baru menimpa yang lama; chat di akar tidak mencatat apa-apa.
    repo.simpanSumberTerakhir(chatDalam.id, { provider_id: 4, model: null, effort: null })
    expect(repo.ambilSumberTerakhir(chatDalam.id)?.provider_id).toBe(4)
    expect(repo.ambilSumberTerakhir(chat2.id)?.provider_id).toBe(3)
    const chatAkar = repo.buatNode({ jenis: 'chat', nama: 'Z' })
    repo.simpanSumberTerakhir(chatAkar.id, { provider_id: 9, model: null, effort: null })
    expect(repo.ambilSumberTerakhir(chatAkar.id)).toBeNull()
  })

  it('mode izin terakhir dicatat di grup induk dan diwarisi chat baru (T-104)', () => {
    const grup = repo.buatNode({ jenis: 'grup', nama: 'Kerjaan', parent_id: akar })
    const dalam = repo.buatNode({ jenis: 'grup', nama: 'Dalam', parent_id: grup.id })
    const chat1 = repo.buatNode({ jenis: 'chat', nama: 'A', parent_id: grup.id })
    const chat2 = repo.buatNode({ jenis: 'chat', nama: 'B', parent_id: grup.id })
    const chatDalam = repo.buatNode({ jenis: 'chat', nama: 'C', parent_id: dalam.id })
    expect(repo.ambilModeIzinTerakhir(chat2.id)).toBeNull()

    repo.simpanModeIzinTerakhir(chat1.id, 'terima_edit')
    expect(repo.ambilModeIzinTerakhir(chat2.id)).toBe('terima_edit')
    // Grup dalam belum punya catatan sendiri: ikut leluhur terdekat.
    expect(repo.ambilModeIzinTerakhir(chatDalam.id)).toBe('terima_edit')
    // Catatan di grup dalam menimpa warisan dari atas, untuk cabangnya sendiri.
    repo.simpanModeIzinTerakhir(chatDalam.id, 'bypass')
    expect(repo.ambilModeIzinTerakhir(chatDalam.id)).toBe('bypass')
    expect(repo.ambilModeIzinTerakhir(chat2.id)).toBe('terima_edit')
    // Chat di akar tidak punya induk: tidak mencatat apa-apa.
    const chatAkar = repo.buatNode({ jenis: 'chat', nama: 'Z' })
    repo.simpanModeIzinTerakhir(chatAkar.id, 'bypass')
    expect(repo.ambilModeIzinTerakhir(chatAkar.id)).toBeNull()
  })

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
