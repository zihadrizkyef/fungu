/** Uji pratinjau lampiran non-gambar dan ambang teks tempelan (T-129, A23 & A24). */
import { describe, expect, it } from 'vitest'
import {
  AMBANG_TEMPEL_BARIS,
  AMBANG_TEMPEL_KARAKTER,
  BATAS_PRATINJAU_TEKS,
  catatanTempelan,
  ekstensiDari,
  isiTeksLampiran,
  jenisPratinjau,
  jumlahBaris,
  kenaTeksTempelan,
  labelJenisBerkas
} from '../../src/renderer/chat/pratinjau-lampiran'

const base64 = (teks: string): string => Buffer.from(teks, 'utf8').toString('base64')

describe('jenisPratinjau', () => {
  it('mengenali gambar, PDF, video, dan teks dari MIME', () => {
    expect(jenisPratinjau('image/png', 'a.png')).toBe('gambar')
    expect(jenisPratinjau('application/pdf', 'rencana.pdf')).toBe('pdf')
    expect(jenisPratinjau('video/mp4', 'rekaman.mp4')).toBe('video')
    expect(jenisPratinjau('text/plain', 'log.txt')).toBe('teks')
    expect(jenisPratinjau('application/json', 'data')).toBe('teks')
    expect(jenisPratinjau('application/zip', 'bundel.zip')).toBe('lain')
  })

  it('memakai ekstensi saat MIME tidak membantu (octet-stream)', () => {
    expect(jenisPratinjau('application/octet-stream', 'rencana-rilis.PDF')).toBe('pdf')
    expect(jenisPratinjau('application/octet-stream', 'rekaman-kanvas.mp4')).toBe('video')
    expect(jenisPratinjau('application/octet-stream', 'catatan.md')).toBe('teks')
    expect(jenisPratinjau('application/octet-stream', 'aplikasi.exe')).toBe('lain')
  })

  it('SVG dibaca sebagai teks, bukan gambar yang dikirim ke model', () => {
    expect(jenisPratinjau('image/svg+xml', 'ikon.svg')).toBe('teks')
  })
})

describe('labelJenisBerkas', () => {
  it('memakai ekstensi nama berkas', () => {
    expect(labelJenisBerkas('application/pdf', 'rencana-rilis.pdf')).toBe('PDF')
    expect(labelJenisBerkas('video/mp4', 'rekaman.mp4')).toBe('MP4')
    expect(labelJenisBerkas('text/plain', 'Teks tempelan.txt')).toBe('TXT')
  })

  it('tanpa ekstensi jatuh ke jenis MIME', () => {
    expect(labelJenisBerkas('application/pdf', '')).toBe('PDF')
    expect(labelJenisBerkas('video/webm', '')).toBe('VIDEO')
    expect(labelJenisBerkas('application/zip', '')).toBe('FILE')
  })
})

describe('ekstensiDari', () => {
  it('mengambil ekstensi huruf kecil dari nama, bukan dari folder', () => {
    expect(ekstensiDari('C:\\folder.kerja\\Berkas.TXT')).toBe('txt')
    expect(ekstensiDari('tanpa-ekstensi')).toBe('')
    expect(ekstensiDari('.gitignore')).toBe('')
  })
})

describe('isiTeksLampiran', () => {
  it('mengembalikan isi teks UTF-8 apa adanya', () => {
    const hasil = isiTeksLampiran({ data: base64('halo dunia\nbaris dua'), mime: 'text/plain' })
    expect(hasil).toEqual({ keadaan: 'teks', teks: 'halo dunia\nbaris dua' })
  })

  it('byte nol atau UTF-8 tidak sah dianggap biner', () => {
    const biner = Buffer.from([0x50, 0x4b, 0x03, 0x00, 0x14]).toString('base64')
    expect(isiTeksLampiran({ data: biner, mime: 'application/zip' })).toEqual({ keadaan: 'biner' })
    const rusak = Buffer.from([0xff, 0xfe, 0x81]).toString('base64')
    expect(isiTeksLampiran({ data: rusak, mime: 'text/plain' })).toEqual({ keadaan: 'biner' })
  })

  it('isi kosong dan isi kebesaran dilaporkan terpisah', () => {
    expect(isiTeksLampiran({ data: '', mime: 'text/plain' })).toEqual({ keadaan: 'kosong' })
    const besar = base64('x'.repeat(BATAS_PRATINJAU_TEKS + 10))
    expect(isiTeksLampiran({ data: besar, mime: 'text/plain' })).toEqual({
      keadaan: 'kebesaran',
      ukuran: BATAS_PRATINJAU_TEKS + 10
    })
    // Batas bisa diturunkan pemanggil (dipakai uji ini supaya tidak membuat 1 MB sungguhan).
    expect(isiTeksLampiran({ data: besar, mime: 'text/plain' }, 10)).toEqual({
      keadaan: 'kebesaran',
      ukuran: BATAS_PRATINJAU_TEKS + 10
    })
  })
})

describe('kenaTeksTempelan (A24)', () => {
  it('teks pendek tetap masuk kotak tulis', () => {
    expect(kenaTeksTempelan('halo dunia')).toBe(false)
    expect(kenaTeksTempelan('a'.repeat(AMBANG_TEMPEL_KARAKTER))).toBe(false)
    expect(
      kenaTeksTempelan(Array.from({ length: AMBANG_TEMPEL_BARIS }, () => 'x').join('\n'))
    ).toBe(false)
  })

  it('lebih dari 1.200 karakter atau lebih dari 30 baris jadi tempelan', () => {
    expect(kenaTeksTempelan('a'.repeat(AMBANG_TEMPEL_KARAKTER + 1))).toBe(true)
    expect(
      kenaTeksTempelan(Array.from({ length: AMBANG_TEMPEL_BARIS + 1 }, () => 'x').join('\n'))
    ).toBe(true)
  })

  it('baris dihitung tanpa baris kosong di ujung; teks kosong bukan tempelan', () => {
    const tigaPuluhSatu = Array.from({ length: AMBANG_TEMPEL_BARIS + 1 }, () => 'x').join('\r\n')
    expect(kenaTeksTempelan(`${tigaPuluhSatu}\n\n`)).toBe(true)
    expect(kenaTeksTempelan('   \n\n')).toBe(false)
    expect(jumlahBaris('a\nb\n')).toBe(2)
  })
})

describe('catatanTempelan', () => {
  it('menyebut baris, karakter, dan asal tempelan', () => {
    const teks = Array.from({ length: 64 }, () => 'x'.repeat(100)).join('\n')
    const catatan = catatanTempelan(teks)
    expect(catatan).toContain('64 baris')
    // 64 baris × 100 huruf + 63 baris baru.
    expect(catatan).toContain('6.463 karakter')
    expect(catatan).toContain('dari papan klip')
  })
})
