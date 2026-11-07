/** Uji aturan lampiran pesan (T-103): batas ukuran, nama berkas aman, thumbnail, deteksi teks. */
import { describe, expect, it } from 'vitest'
import {
  gambarKeModel,
  namaLampiranAman,
  terlihatTeks,
  thumbSah,
  ukuranDariBase64
} from '../../src/shared/lampiran'

const base64 = (teks: string): string => Buffer.from(teks, 'utf8').toString('base64')

describe('ukuranDariBase64', () => {
  it('menghitung ukuran asli, termasuk tanpa padding', () => {
    expect(ukuranDariBase64('')).toBe(0)
    expect(ukuranDariBase64(base64('halo'))).toBe(4)
    expect(ukuranDariBase64(base64('halo dunia'))).toBe(10)
    expect(ukuranDariBase64(` ${base64('abc')}\n`)).toBe(3)
  })
})

describe('namaLampiranAman', () => {
  it('membuang folder dan karakter terlarang Windows', () => {
    expect(namaLampiranAman('C:\\kerja\\laporan.csv', 'text/csv')).toBe('laporan.csv')
    expect(namaLampiranAman('/tmp/a/laporan.csv', 'text/csv')).toBe('laporan.csv')
    expect(namaLampiranAman('a:b*c?.png', 'image/png')).toBe('abc.png')
    expect(namaLampiranAman('..\\..\\kunci', 'application/octet-stream')).toBe('kunci.bin')
  })

  it('selalu memberi ekstensi dari jenis MIME bila nama tidak punya', () => {
    expect(namaLampiranAman('', 'image/png')).toBe('lampiran.png')
    expect(namaLampiranAman('catatan', 'text/plain')).toBe('catatan.txt')
    expect(namaLampiranAman('   ', 'application/pdf')).toBe('lampiran.pdf')
    expect(namaLampiranAman('data', 'application/x-tidak-dikenal')).toBe('data.bin')
  })

  it('memotong nama yang kepanjangan', () => {
    const panjang = 'a'.repeat(200) + '.txt'
    expect(namaLampiranAman(panjang, 'text/plain').length).toBe(80)
  })
})

describe('thumbSah', () => {
  it('hanya menerima data URL gambar base64', () => {
    expect(thumbSah('data:image/jpeg;base64,AAA')).toBe('data:image/jpeg;base64,AAA')
    expect(thumbSah('data:text/plain;base64,AA')).toBeNull()
    expect(thumbSah('data:image/png,AAA')).toBeNull()
    expect(thumbSah('http://contoh.test/a.png')).toBeNull()
    expect(thumbSah(null)).toBeNull()
    expect(thumbSah(123)).toBeNull()
  })
})

describe('gambarKeModel', () => {
  it('hanya gambar yang dikenal model yang dikirim langsung', () => {
    expect(gambarKeModel('image/png')).toBe(true)
    expect(gambarKeModel('IMAGE/JPEG')).toBe(true)
    expect(gambarKeModel('image/webp')).toBe(true)
    expect(gambarKeModel('image/svg+xml')).toBe(false)
    expect(gambarKeModel('text/plain')).toBe(false)
  })
})

describe('terlihatTeks', () => {
  it('menolak isi ber-byte nol atau UTF-8 rusak', () => {
    expect(terlihatTeks(new TextEncoder().encode('halo dunia'))).toBe(true)
    expect(terlihatTeks(new Uint8Array([104, 0, 105]))).toBe(false)
    expect(terlihatTeks(new Uint8Array([0xff, 0xfe, 0xfd]))).toBe(false)
  })
})
