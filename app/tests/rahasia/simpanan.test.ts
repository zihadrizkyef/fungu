/** Uji simpanan kunci API: enkripsi bisa diganti, berkas di folder sementara. */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  adaKunci,
  bacaKunci,
  daftarRef,
  hapusKunci,
  nilaiValid,
  refProvider,
  refValid,
  simpanKunci,
  type Enkriptor,
  type SimpananKunci
} from '../../src/main/rahasia/simpanan'

/** Enkripsi tiruan: cukup dibalik, supaya bisa dipastikan yang tersimpan bukan teks biasa. */
const enkriptor: Enkriptor = {
  tersedia: () => true,
  enkripsi: (teks) => Buffer.from(`x:${teks}`, 'utf8'),
  dekripsi: (data) => {
    const teks = data.toString('utf8')
    if (!teks.startsWith('x:')) throw new Error('bukan data terenkripsi')
    return teks.slice(2)
  }
}

let folder = ''
let s: SimpananKunci

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'fungu-rahasia-'))
  s = { jalur: join(folder, 'rahasia.bin'), enkriptor }
})

afterEach(() => {
  rmSync(folder, { recursive: true, force: true })
})

describe('simpan & baca', () => {
  it('kunci kembali utuh, dan berkasnya bukan teks biasa', () => {
    simpanKunci(s, 'fungu/provider/1', '  sk-rahasia  ')
    expect(bacaKunci(s, 'fungu/provider/1')).toBe('sk-rahasia')
    const isi = readFileSync(s.jalur, 'utf8')
    expect(isi).not.toContain('sk-rahasia')
    expect(JSON.parse(isi).versi).toBe(1)
  })

  it('mengganti kunci lama tanpa menyisakan yang lama', () => {
    simpanKunci(s, 'a', 'lama')
    simpanKunci(s, 'a', 'baru')
    expect(bacaKunci(s, 'a')).toBe('baru')
    expect(daftarRef(s)).toEqual(['a'])
  })

  it('entri berbeda tidak saling menimpa', () => {
    simpanKunci(s, 'a', '1')
    simpanKunci(s, 'b', '2')
    expect(bacaKunci(s, 'a')).toBe('1')
    expect(bacaKunci(s, 'b')).toBe('2')
    expect(daftarRef(s)).toEqual(['a', 'b'])
  })

  it('belum ada berkas = belum ada kunci', () => {
    expect(bacaKunci(s, 'belum')).toBeNull()
    expect(adaKunci(s, 'belum')).toBe(false)
    expect(daftarRef(s)).toEqual([])
    expect(existsSync(s.jalur)).toBe(false)
  })
})

describe('hapus', () => {
  it('menghapus satu entri saja', () => {
    simpanKunci(s, 'a', '1')
    simpanKunci(s, 'b', '2')
    expect(hapusKunci(s, 'a')).toBe(true)
    expect(bacaKunci(s, 'a')).toBeNull()
    expect(bacaKunci(s, 'b')).toBe('2')
    expect(hapusKunci(s, 'a')).toBe(false)
  })
})

describe('ketahanan', () => {
  it('berkas rusak dianggap kosong, bukan bikin aplikasi gagal', () => {
    simpanKunci(s, 'a', '1')
    writeFileSync(s.jalur, '{bukan json')
    expect(daftarRef(s)).toEqual([])
    expect(bacaKunci(s, 'a')).toBeNull()
    // Masih bisa menulis lagi sesudahnya.
    simpanKunci(s, 'a', '2')
    expect(bacaKunci(s, 'a')).toBe('2')
  })

  it('kunci yang tidak bisa didekripsi jadi null', () => {
    simpanKunci(s, 'a', '1')
    const rusak: SimpananKunci = {
      jalur: s.jalur,
      enkriptor: {
        ...enkriptor,
        dekripsi: () => {
          throw new Error('gagal')
        }
      }
    }
    expect(bacaKunci(rusak, 'a')).toBeNull()
  })

  it('menolak menyimpan kalau enkripsi OS tidak tersedia', () => {
    const mati: SimpananKunci = {
      jalur: s.jalur,
      enkriptor: { ...enkriptor, tersedia: () => false }
    }
    expect(() => simpanKunci(mati, 'a', '1')).toThrow(/tidak bisa menyimpan kunci/)
  })
})

describe('pemeriksaan masukan', () => {
  it('ref_kunci wajib teks pendek', () => {
    expect(refValid('  a  ')).toBe('a')
    expect(() => refValid('')).toThrow(/tidak boleh kosong/)
    expect(() => refValid('x'.repeat(300))).toThrow(/terlalu panjang/)
    expect(() => refValid(5)).toThrow(/harus teks/)
  })

  it('nilai kunci wajib teks, spasinya dibuang di ujung', () => {
    expect(nilaiValid('  sk-1 ')).toBe('sk-1')
    expect(() => nilaiValid('   ')).toThrow(/tidak boleh kosong/)
  })

  it('nama entri provider memakai id', () => {
    expect(refProvider(7)).toBe('fungu/provider/7')
  })
})
