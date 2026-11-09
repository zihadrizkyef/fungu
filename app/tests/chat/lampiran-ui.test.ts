/** Uji pratinjau gambar lampiran pesan user (T-118). */
import { describe, expect, it } from 'vitest'
import {
  bisaPratinjauTersimpan,
  daftarPratinjau,
  gambarPratinjauLampiran,
  gambarPratinjauTersimpan,
  type LampiranUi
} from '../../src/renderer/chat/lampiran-ui'
import type { LampiranTampil } from '../../src/renderer/chat/pesan'
import type { GambarJawaban } from '../../src/renderer/chat/galeri-gambar'

const lampiranUi = (ubah: Partial<LampiranUi> = {}): LampiranUi => ({
  id: 'l1',
  nama: 'tangkapan.png',
  mime: 'image/png',
  ukuran: 3,
  data: 'AAA',
  thumb: 'data:image/jpeg;base64,BBB',
  ...ubah
})

const lampiranTampil = (ubah: Partial<LampiranTampil> = {}): LampiranTampil => ({
  nama: 'tangkapan.png',
  ukuran: 3,
  mime: 'image/png',
  gambar: true,
  thumb: 'data:image/jpeg;base64,BBB',
  jalur: 'C:\\data\\fungu\\lampiran\\7\\123-1-tangkapan.png',
  ...ubah
})

describe('gambarPratinjauLampiran (belum dikirim)', () => {
  it('memakai isi penuh, bukan thumbnail', () => {
    const g = gambarPratinjauLampiran(lampiranUi())
    expect(g).not.toBeNull()
    expect(g?.tampil).toBe('data:image/png;base64,AAA')
    expect(g?.sumber).toBe('data:image/png;base64,AAA')
    expect(g?.jenis).toBe('data')
    expect(g?.alt).toBe('tangkapan.png')
    expect(g?.judul).toBe('tangkapan.png')
    expect(g?.alasan).toBeNull()
  })

  it('bukan gambar atau isinya kosong → tidak ada pratinjau', () => {
    expect(gambarPratinjauLampiran(lampiranUi({ mime: 'application/pdf' }))).toBeNull()
    expect(gambarPratinjauLampiran(lampiranUi({ data: '' }))).toBeNull()
  })
})

describe('gambarPratinjauTersimpan (sudah dikirim)', () => {
  it('membuka berkas aslinya di folder data Fungu', () => {
    const g = gambarPratinjauTersimpan(lampiranTampil())
    expect(g?.jenis).toBe('berkas')
    expect(g?.tampil).toBe('file:///C:/data/fungu/lampiran/7/123-1-tangkapan.png')
    expect(g?.sumber).toBe('C:\\data\\fungu\\lampiran\\7\\123-1-tangkapan.png')
    expect(g?.alt).toBe('tangkapan.png')
  })

  it('berkas gagal disimpan → thumbnail jadi pilihan terakhir', () => {
    const g = gambarPratinjauTersimpan(lampiranTampil({ jalur: null }))
    expect(g?.jenis).toBe('data')
    expect(g?.tampil).toBe('data:image/jpeg;base64,BBB')
  })

  it('tanpa jalur dan tanpa thumbnail, atau bukan gambar → tidak ada pratinjau', () => {
    expect(gambarPratinjauTersimpan(lampiranTampil({ jalur: null, thumb: null }))).toBeNull()
    expect(gambarPratinjauTersimpan(lampiranTampil({ gambar: false }))).toBeNull()
  })
})

describe('daftarPratinjau', () => {
  const gambar = (nama: string): GambarJawaban => ({
    sumber: nama,
    tampil: nama,
    jenis: 'data',
    alt: nama,
    judul: null,
    alasan: null
  })
  const berkas: LampiranTampil[] = [
    lampiranTampil({ nama: 'a.png' }),
    lampiranTampil({ nama: 'catatan.txt', gambar: false, thumb: null, jalur: null }),
    lampiranTampil({ nama: 'b.png' })
  ]
  const gambarDari = (l: LampiranTampil): GambarJawaban | null => (l.gambar ? gambar(l.nama) : null)

  it('melewati lampiran yang bukan gambar dan menunjuk gambar yang diklik', () => {
    const hasil = daftarPratinjau(berkas, gambarDari, 2)
    expect(hasil.daftar.map((g) => g.alt)).toEqual(['a.png', 'b.png'])
    expect(hasil.awal).toBe(1)
  })

  it('gambar pertama → indeks 0; tidak ada yang cocok → 0', () => {
    expect(daftarPratinjau(berkas, gambarDari, 0).awal).toBe(0)
    expect(daftarPratinjau(berkas, gambarDari, 1).awal).toBe(0)
  })

  it('daftar kosong kalau tidak ada gambar sama sekali', () => {
    const hasil = daftarPratinjau([berkas[1]!], gambarDari, 0)
    expect(hasil.daftar).toEqual([])
    expect(hasil.awal).toBe(0)
  })
})

describe('bisaPratinjauTersimpan (T-162)', () => {
  const luar = lampiranTampil({ gambar: false, thumb: null })

  it('PDF, video, dan teks di folder data Fungu bisa dipratinjau', () => {
    expect(bisaPratinjauTersimpan({ ...luar, nama: 'laporan.pdf', mime: 'application/pdf' })).toBe(
      true
    )
    expect(
      bisaPratinjauTersimpan({ ...luar, nama: 'rekaman.mp4', mime: 'video/mp4' })
    ).toBe(true)
    expect(bisaPratinjauTersimpan({ ...luar, nama: 'log.txt', mime: 'text/plain' })).toBe(true)
    // MIME kacau tapi ekstensinya jelas: ikut didukung, sama seperti komposer.
    expect(
      bisaPratinjauTersimpan({
        ...luar,
        nama: 'laporan.pdf',
        mime: 'application/octet-stream'
      })
    ).toBe(true)
  })

  it('jenis yang belum didukung tetap jadi chip, tapi tidak bisa diklik', () => {
    expect(
      bisaPratinjauTersimpan({ ...luar, nama: 'arsip.zip', mime: 'application/zip' })
    ).toBe(false)
    expect(
      bisaPratinjauTersimpan({
        ...luar,
        nama: 'program.exe',
        mime: 'application/octet-stream'
      })
    ).toBe(false)
  })

  it('tanpa jalur (penyimpanan dulu gagal) tidak bisa dipratinjau', () => {
    expect(
      bisaPratinjauTersimpan({
        nama: 'laporan.pdf',
        mime: 'application/pdf',
        jalur: null
      })
    ).toBe(false)
    expect(bisaPratinjauTersimpan({ ...luar, jalur: '   ' })).toBe(false)
  })
})
