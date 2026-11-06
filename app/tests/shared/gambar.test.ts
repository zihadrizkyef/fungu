/** Uji aturan gambar bersama renderer & main (T-081). */
import { describe, expect, it } from 'vitest'
import {
  BATAS_GAMBAR_BYTES,
  BATAS_SUMBER_GAMBAR,
  bacaDataUrlGambar,
  ekstensiDariMime,
  ekstensiGambarDariJalur,
  mimeDariEkstensi,
  NAMA_GAMBAR_CADANGAN,
  rapikanNamaGambar
} from '../../src/shared/gambar'

describe('bacaDataUrlGambar', () => {
  it('mengurai jenis dan isi base64', () => {
    expect(bacaDataUrlGambar('data:image/png;base64,AAAA')).toEqual({
      mime: 'image/png',
      base64: 'AAAA'
    })
    expect(bacaDataUrlGambar('data:IMAGE/JPEG;charset=utf-8;base64,/9j/')).toEqual({
      mime: 'image/jpeg',
      base64: '/9j/'
    })
  })

  it('menerima base64 yang terpotong baris', () => {
    expect(bacaDataUrlGambar('data:image/png;base64,AA\nAA')?.base64).toBe('AAAA')
  })

  it('menolak yang bukan data URL gambar base64', () => {
    for (const teks of [
      'https://contoh.test/a.png',
      'data:text/plain;base64,AAAA',
      'data:image/png,AAAA',
      'data:image/png;base64,',
      'data:;base64,AAAA'
    ]) {
      expect(bacaDataUrlGambar(teks)).toBeNull()
    }
  })
})

describe('ekstensi & jenis MIME', () => {
  it('memetakan jenis gambar ke ekstensi dan sebaliknya', () => {
    expect(ekstensiDariMime('image/png')).toBe('png')
    expect(ekstensiDariMime('image/svg+xml')).toBe('svg')
    expect(ekstensiDariMime('text/html')).toBeNull()
    expect(mimeDariEkstensi('JPG')).toBe('image/jpeg')
    expect(mimeDariEkstensi('.webp')).toBe('image/webp')
    expect(mimeDariEkstensi('exe')).toBeNull()
  })

  it('mengenali ekstensi hanya untuk jenis gambar', () => {
    expect(ekstensiGambarDariJalur('C:\\a\\shot.PNG')).toBe('png')
    expect(ekstensiGambarDariJalur('/home/u/kucing.jpeg')).toBe('jpeg')
    expect(ekstensiGambarDariJalur('C:\\a\\catatan.txt')).toBeNull()
    expect(ekstensiGambarDariJalur('C:\\a\\tanpa-ekstensi')).toBeNull()
  })
})

describe('rapikanNamaGambar', () => {
  it('membuang folder, jadi hanya nama berkas yang tersisa', () => {
    expect(rapikanNamaGambar('../../evil.png', 'png')).toBe('evil.png')
    expect(rapikanNamaGambar('C:\\Users\\a\\shot.png', 'png')).toBe('shot.png')
    expect(rapikanNamaGambar('/home/u/shot.png', 'png')).toBe('shot.png')
  })

  it('menambahkan ekstensi kalau belum ada, dan mempertahankan yang sudah gambar', () => {
    expect(rapikanNamaGambar('tangkapan layar', 'png')).toBe('tangkapan layar.png')
    expect(rapikanNamaGambar('data.webp', 'png')).toBe('data.webp')
  })

  it('membuang karakter yang tidak sah di Windows dan nama kosong jadi cadangan', () => {
    expect(rapikanNamaGambar('a<b>c:d|e?f*g.png', 'png')).toBe('abcdefg.png')
    expect(rapikanNamaGambar('   ', 'png')).toBe(`${NAMA_GAMBAR_CADANGAN}.png`)
    expect(rapikanNamaGambar(null, 'jpg')).toBe(`${NAMA_GAMBAR_CADANGAN}.jpg`)
    expect(rapikanNamaGambar('...', 'png')).toBe(`${NAMA_GAMBAR_CADANGAN}.png`)
  })
})

describe('batas ukuran', () => {
  it('batas teks sumber cukup untuk data URL 32 MB', () => {
    expect(BATAS_GAMBAR_BYTES).toBe(32 * 1024 * 1024)
    // base64 ≈ 4/3 ukuran asli; batas teks harus lebih longgar dari itu.
    expect(BATAS_SUMBER_GAMBAR).toBeGreaterThan((BATAS_GAMBAR_BYTES * 4) / 3)
  })
})
