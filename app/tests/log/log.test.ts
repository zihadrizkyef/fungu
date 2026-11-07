/** Uji log diagnostik (T-097): format, penyamaran rahasia, masa simpan, dan penulisan berkas. */
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  BATAS_BERKAS_BYTE,
  BATAS_PESAN,
  berkasKedaluwarsa,
  formatBaris,
  namaBerkasLog,
  tanggalDariNama
} from '../../src/main/log/format'
import { catat, hentikanLog, mulaiLog } from '../../src/main/log/log'
import { JENIS_EVENT_KENDALA, gagalMuatPerluDicatat, teksGalat } from '../../src/main/log/pasang'
import { samarkanRahasia } from '../../src/main/log/redaksi'

describe('samarkanRahasia', () => {
  it('menyamarkan kunci berawalan umum, Bearer, JWT, dan kunci akses AWS', () => {
    const teks =
      'k=sk-ant-api03-ABCDEFGHIJKLMNOP h: Bearer abcdef1234567890 j: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIx.sig a: AKIAABCDEFGHIJKLMNOP'
    const hasil = samarkanRahasia(teks)
    expect(hasil).not.toContain('ABCDEFGHIJKLMNOP')
    expect(hasil).not.toContain('abcdef1234567890')
    expect(hasil).not.toContain('eyJzdWIiOiIx')
    expect(hasil).toContain('[disamarkan]')
  })

  it('menyamarkan nilai untuk nama rahasia (api_key, password, token) dan sandi di URL', () => {
    const hasil = samarkanRahasia(
      'api_key=abc123 {"password": "hunter2"} token: xyz postgres://admin:s3cr3t@db.host/x'
    )
    for (const rahasia of ['abc123', 'hunter2', 'xyz', 's3cr3t'])
      expect(hasil).not.toContain(rahasia)
    expect(hasil).toContain('api_key=[disamarkan]')
    expect(hasil).toContain('admin:[disamarkan]@db.host')
  })

  it('teks biasa tidak berubah', () => {
    const t = 'Proses keluar dengan kode 1 di C:\\Users\\zihad\\Documents\\Fungu'
    expect(samarkanRahasia(t)).toBe(t)
  })
})

describe('format log', () => {
  it('nama berkas memakai tanggal lokal dan bisa dibaca balik', () => {
    const n = namaBerkasLog(new Date(2026, 10, 7, 23, 59))
    expect(n).toBe('fungu-2026-11-07.log')
    expect(tanggalDariNama(n)?.getDate()).toBe(7)
    expect(tanggalDariNama('catatan.txt')).toBeNull()
  })

  it('baris memuat waktu, tingkat, sumber; pesan multibaris diberi indentasi; rahasia disamarkan', () => {
    const b = formatBaris(
      new Date('2026-11-07T01:02:03.000Z'),
      'ERROR',
      'agent chat #3',
      'gagal\nbaris dua token=rahasiaku'
    )
    expect(
      b.startsWith('2026-11-07T01:02:03.000Z [ERROR] agent chat #3  gagal\n    baris dua')
    ).toBe(true)
    expect(b).not.toContain('rahasiaku')
    expect(b.endsWith('\n')).toBe(true)
  })

  it('pesan raksasa dipotong dengan petunjuk jumlah sisa', () => {
    const b = formatBaris(new Date(), 'WARN', 's', 'x'.repeat(BATAS_PESAN + 50))
    expect(b).toContain('… [+50]')
  })

  it('hanya berkas log Fungu yang lewat 7 hari dianggap kedaluwarsa', () => {
    const sekarang = new Date(2026, 10, 7, 12)
    const hasil = berkasKedaluwarsa(
      ['fungu-2026-10-30.log', 'fungu-2026-10-31.log', 'fungu-2026-11-07.log', 'catatan-saya.log'],
      sekarang
    )
    expect(hasil).toEqual(['fungu-2026-10-30.log', 'fungu-2026-10-31.log'])
  })
})

describe('penulisan berkas log', () => {
  let folder: string
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'fungu-log-'))
  })
  afterEach(() => {
    hentikanLog()
    rmSync(folder, { recursive: true, force: true })
  })

  it('mulaiLog membuat folder, membuang log lama, dan tidak menyentuh berkas lain', () => {
    const sekarang = new Date(2026, 10, 7)
    writeFileSync(join(folder, 'fungu-2026-10-01.log'), 'lama')
    writeFileSync(join(folder, 'fungu-2026-11-06.log'), 'baru')
    writeFileSync(join(folder, 'bukan-log.txt'), 'x')
    expect(mulaiLog(folder, sekarang)).toBe(folder)
    expect(readdirSync(folder).sort()).toEqual(['bukan-log.txt', 'fungu-2026-11-06.log'])
  })

  it('catat menambah baris ke berkas hari itu, dan tak melakukan apa-apa sebelum mulaiLog', () => {
    const waktu = new Date(2026, 10, 7, 9, 0, 0)
    catat('INFO', 'a', 'sebelum mulai', waktu)
    expect(readdirSync(folder)).toEqual([])
    mulaiLog(folder, waktu)
    catat('INFO', 'app', 'satu', waktu)
    catat('ERROR', 'agent chat #3', 'dua', waktu)
    const isi = readFileSync(join(folder, 'fungu-2026-11-07.log'), 'utf8')
    expect(isi.split('\n').filter(Boolean)).toHaveLength(2)
    expect(isi).toContain('[ERROR] agent chat #3  dua')
  })

  it('berkas yang sudah penuh berhenti menerima entri dan hanya memberi tahu sekali', () => {
    const waktu = new Date(2026, 10, 7)
    mulaiLog(folder, waktu)
    const jalur = join(folder, 'fungu-2026-11-07.log')
    writeFileSync(jalur, 'x'.repeat(BATAS_BERKAS_BYTE))
    catat('ERROR', 's', 'a', waktu)
    catat('ERROR', 's', 'b', waktu)
    const isi = readFileSync(jalur, 'utf8')
    expect(isi.match(/penuh/g)).toHaveLength(1)
    expect(isi).not.toContain('] s  a')
  })

  it('catat tidak melempar walau folder tujuan hilang', () => {
    mulaiLog(folder)
    rmSync(folder, { recursive: true, force: true })
    expect(() => catat('ERROR', 's', 'tetap aman')).not.toThrow()
  })
})

describe('pasang', () => {
  it('teksGalat memakai stack untuk Error dan teks apa adanya untuk string', () => {
    expect(teksGalat(new Error('boom'))).toContain('boom')
    expect(teksGalat('teks')).toBe('teks')
  })

  it('gagal muat karena navigasi dibatalkan (-3, ERR_ABORTED) bukan galat; kode lain dicatat', () => {
    expect(gagalMuatPerluDicatat(-3)).toBe(false)
    expect(gagalMuatPerluDicatat(-6)).toBe(true) // ERR_FILE_NOT_FOUND
    expect(gagalMuatPerluDicatat(-105)).toBe(true) // ERR_NAME_NOT_RESOLVED
  })

  it('event kendala yang dicatat: error dan belum_login saja', () => {
    expect(JENIS_EVENT_KENDALA.has('error')).toBe(true)
    expect(JENIS_EVENT_KENDALA.has('belum_login')).toBe(true)
    expect(JENIS_EVENT_KENDALA.has('teks')).toBe(false)
  })
})
