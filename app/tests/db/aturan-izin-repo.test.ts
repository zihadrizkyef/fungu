/** Uji repo aturan izin (T-137, C03): tambah, daftar, hapus, dedup per folder. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import {
  daftarAturanIzin,
  hapusAturanIzin,
  tambahAturanIzin
} from '../../src/main/db/aturan-izin-repo'

beforeEach(() => {
  bukaDb(':memory:')
})

afterEach(() => tutupDb())

describe('aturan izin per folder kerja', () => {
  it('tambah dan daftar aturan satu folder', () => {
    tambahAturanIzin('D:\\proyek\\olsera', 'Bash', 'npm *')
    tambahAturanIzin('D:\\proyek\\olsera', 'Write', '*')
    const semua = daftarAturanIzin('D:\\proyek\\olsera')
    expect(semua.map((a) => [a.alat, a.pola])).toEqual([
      ['Bash', 'npm *'],
      ['Write', '*']
    ])
    expect(semua[0]!.folder).toBe('D:\\proyek\\olsera')
  })

  it('aturan folder lain tidak ikut', () => {
    tambahAturanIzin('D:\\proyek\\a', 'Bash', 'npm *')
    tambahAturanIzin('D:\\proyek\\b', 'Bash', 'yarn *')
    expect(daftarAturanIzin('D:\\proyek\\a').map((a) => a.pola)).toEqual(['npm *'])
  })

  it('pola sama diabaikan (bukan galat), pola beda tetap masuk', () => {
    tambahAturanIzin('C:\\kerja', 'Bash', 'npm test *')
    const satu = tambahAturanIzin('C:\\kerja', 'Bash', 'npm test *')
    expect(daftarAturanIzin('C:\\kerja')).toHaveLength(1)
    expect(satu.pola).toBe('npm test *')
    tambahAturanIzin('C:\\kerja', 'Bash', 'npm run *')
    expect(daftarAturanIzin('C:\\kerja')).toHaveLength(2)
  })

  it('spasi tepi dirapikan supaya dedup bekerja', () => {
    tambahAturanIzin('C:\\kerja', ' Bash ', ' npm * ')
    const satu = tambahAturanIzin('C:\\kerja', 'Bash', 'npm *')
    expect(daftarAturanIzin('C:\\kerja')).toHaveLength(1)
    expect(satu.alat).toBe('Bash')
  })

  it('hapus mengembalikan true sekali, lalu false', () => {
    const satu = tambahAturanIzin('C:\\kerja', 'Bash', 'npm *')
    expect(hapusAturanIzin(satu.id)).toBe(true)
    expect(hapusAturanIzin(satu.id)).toBe(false)
    expect(daftarAturanIzin('C:\\kerja')).toHaveLength(0)
  })
})
