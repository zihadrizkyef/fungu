/** Uji aksi pesan di panel chat (T-132): pemilihan aksi per balon + ringkasan fork. */
import { describe, expect, it } from 'vitest'
import { aksiBalon, teksFork, type KondisiAksi } from '../../src/renderer/chat/aksi-pesan'
import type { ItemChat } from '../../src/renderer/chat/pesan'

const diam: KondisiAksi = { pesanTerakhir: false, diam: true }
const user = (teks: string, id = 'e1'): ItemChat => ({
  jenis: 'user',
  id,
  teks,
  lampiran: []
})
const agent = (teks: string, id = 'e2'): ItemChat => ({
  jenis: 'teks',
  id,
  teks,
  dariSubagent: false
})

describe('aksiBalon', () => {
  it('pesan user saat diam: salin, edit, ulangi (kalau terakhir), fork', () => {
    expect(aksiBalon(user('hai'), { ...diam, pesanTerakhir: true })).toEqual([
      'salin',
      'edit',
      'ulangi',
      'fork'
    ])
    // Bukan pesan terakhir: ulangi tidak ditawarkan.
    expect(aksiBalon(user('hai'), diam)).toEqual(['salin', 'edit', 'fork'])
  })

  it('jawaban agent: cuma salin dan fork', () => {
    expect(aksiBalon(agent('jawab'), { ...diam, pesanTerakhir: true })).toEqual([
      'salin',
      'fork'
    ])
  })

  it('saat agent jalan: edit dan ulangi disembunyikan', () => {
    expect(aksiBalon(user('hai'), { pesanTerakhir: true, diam: false })).toEqual([
      'salin',
      'fork'
    ])
  })

  it('balon non-percakapan (tool, galat, dsb.): tanpa aksi', () => {
    const tool: ItemChat = {
      jenis: 'tool',
      id: 'e3',
      alat: 'Bash',
      ringkas: 'Jalankan perintah',
      masukan: 'ls',
      keluaran: null,
      gambar: [],
      keadaan: 'jalan'
    }
    expect(aksiBalon(tool, { ...diam, pesanTerakhir: true })).toEqual([])
  })
})

describe('teksFork', () => {
  it('menyusun potongan percakapan sampai titik fork, dengan penanda asal', () => {
    const items = [user('benerin pencarian'), agent('udah, coba deh'), user('makasih', 'e3')]
    const hasil = teksFork('Olsera POS', items, 'e2')!
    expect(hasil).toContain('Dilanjutkan dari chat “Olsera POS”')
    expect(hasil).toContain('Kamu: benerin pencarian')
    expect(hasil).toContain('Agent: udah, coba deh')
    // Pesan sesudah titik fork tidak ikut.
    expect(hasil).not.toContain('makasih')
  })

  it('pesan agent terpotong di titik yang sama tetap ikut habis', () => {
    const items = [user('pertanyaan'), agent('jawaban')]
    const hasil = teksFork('c', items, 'e2')!
    expect(hasil).toContain('Agent: jawaban')
  })

  it('tanpa percakapan yang layak dibawa: null', () => {
    const kosong: ItemChat[] = [
      { jenis: 'thinking', id: 'e1', teks: 'mikir' }
    ]
    expect(teksFork('chat', kosong, 'e1')).toBeNull()
  })

  it('ringkasan kepanjangan dipangkas dari depan, ujungnya dipertahankan', () => {
    const items = [user('k'.repeat(7_000), 'e1'), user('penting banget', 'e2')]
    const hasil = teksFork('chat', items, 'e2')!
    expect(hasil.length).toBeLessThan(7_000)
    expect(hasil).toContain('penting banget')
    expect(hasil).toContain('dipangkas')
  })
})
