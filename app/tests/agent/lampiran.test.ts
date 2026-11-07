/** Uji lampiran pesan di main (T-103): pemeriksaan kiriman renderer, simpan ke disk, susun pesan. */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  LampiranError,
  bacaDaftarLampiran,
  simpanLampiran,
  susunPesanLampiran
} from '../../src/main/agent/lampiran'

let folder: string | null = null

afterEach(() => {
  if (folder) rmSync(folder, { recursive: true, force: true })
  folder = null
})

const b64 = (isi: Buffer | string): string => Buffer.from(isi).toString('base64')

describe('bacaDaftarLampiran', () => {
  it('daftar kosong/tiada = tidak ada lampiran', () => {
    expect(bacaDaftarLampiran(undefined)).toEqual([])
    expect(bacaDaftarLampiran(null)).toEqual([])
    expect(bacaDaftarLampiran([])).toEqual([])
  })

  it('menormalkan jenis dan hanya menyimpan thumbnail untuk gambar', () => {
    const daftar = bacaDaftarLampiran([
      { nama: 'a.png', mime: 'IMAGE/PNG', data: b64('a'), thumb: 'data:image/jpeg;base64,AA' },
      { nama: 'b.txt', mime: 'text/plain', data: b64('b'), thumb: 'data:image/jpeg;base64,AA' }
    ])
    expect(daftar[0]).toMatchObject({ nama: 'a.png', mime: 'image/png' })
    expect(daftar[0]?.thumb).toBe('data:image/jpeg;base64,AA')
    expect(daftar[1]?.thumb).toBeNull()
  })

  it('menolak bentuk yang tidak masuk akal', () => {
    expect(() => bacaDaftarLampiran('bukan daftar')).toThrow(LampiranError)
    expect(() => bacaDaftarLampiran([{ nama: 'a', mime: '', data: b64('a') }])).toThrow(
      /Jenis berkas/
    )
    expect(() => bacaDaftarLampiran([{ nama: 'a', mime: 'text/plain', data: '!!bukan!' }])).toThrow(
      /base64/
    )
    expect(() =>
      bacaDaftarLampiran(
        Array.from({ length: 11 }, () => ({ nama: 'a', mime: 'text/plain', data: b64('a') }))
      )
    ).toThrow(/Paling banyak 10/)
  })
})

describe('simpanLampiran', () => {
  it('menulis berkas ke folder chat dengan nama unik dan membaca isi teksnya', () => {
    folder = mkdtempSync(join(tmpdir(), 'fungu-lampiran-'))
    const siap = simpanLampiran(
      folder,
      [
        { nama: 'log.txt', mime: 'text/plain', data: b64('baris satu\nbaris dua') },
        { nama: 'log.txt', mime: 'text/plain', data: b64('lain') },
        { nama: 'gambar.png', mime: 'image/png', data: b64(Buffer.from([1, 2, 3])) }
      ],
      1000
    )

    expect(readdirSync(folder).sort()).toEqual([
      '1000-1-log.txt',
      '1000-2-log.txt',
      '1000-3-gambar.png'
    ])
    expect(readFileSync(join(folder, '1000-1-log.txt'), 'utf8')).toBe('baris satu\nbaris dua')
    expect(siap[0]?.meta).toMatchObject({ nama: 'log.txt', ukuran: 20, gambar: false })
    expect(siap[0]?.isiTeks).toBe('baris satu\nbaris dua')
    expect(siap[1]?.meta.jalur).toBe(join(folder, '1000-2-log.txt'))
    expect(siap[2]?.meta).toMatchObject({ gambar: true, ukuran: 3 })
    // Isi gambar biner tidak pernah ditempel ke pesan.
    expect(siap[2]?.isiTeks).toBeNull()
  })

  it('folder belum ada dibuat sendiri', () => {
    folder = mkdtempSync(join(tmpdir(), 'fungu-lampiran-'))
    const dalam = join(folder, 'chat', '1')
    const siap = simpanLampiran(dalam, [{ nama: 'a.txt', mime: 'text/plain', data: b64('a') }])
    expect(siap).toHaveLength(1)
    expect(readdirSync(dalam)).toHaveLength(1)
  })
})

describe('susunPesanLampiran', () => {
  const siap = () => {
    folder = mkdtempSync(join(tmpdir(), 'fungu-lampiran-'))
    return simpanLampiran(folder, [
      { nama: 'catatan.txt', mime: 'text/plain', data: b64('isi catatan') },
      { nama: 'data.bin', mime: 'application/octet-stream', data: b64(Buffer.from([1, 0, 2])) },
      { nama: 'layar.png', mime: 'image/png', data: b64(Buffer.from([9, 9, 9])) }
    ])
  }

  it('berkas teks ditempel, biner dan gambar disebut path-nya bila model tidak bisa melihat gambar', () => {
    const d = simpanLampiran((folder = mkdtempSync(join(tmpdir(), 'fungu-lampiran-'))), [
      { nama: 'catatan.txt', mime: 'text/plain', data: b64('isi catatan') },
      { nama: 'data.bin', mime: 'application/octet-stream', data: b64(Buffer.from([1, 0, 2])) },
      { nama: 'layar.png', mime: 'image/png', data: b64(Buffer.from([9, 9, 9])) }
    ])
    const pesan = susunPesanLampiran('tolong lihat', d, { kirimGambar: false })
    expect(pesan.gambar).toEqual([])
    expect(pesan.teks).toContain('tolong lihat')
    expect(pesan.teks).toContain('--- lampiran: catatan.txt ---\nisi catatan')
    expect(pesan.teks).toContain(`Lampiran berkas: ${d[1]?.meta.jalur}`)
    expect(pesan.teks).toContain(`Lampiran gambar: ${d[2]?.meta.jalur}`)
  })

  it('gambar dikirim sebagai blok gambar untuk provider Claude', () => {
    const pesan = susunPesanLampiran('cek tangkapan layar', siap(), { kirimGambar: true })
    expect(pesan.gambar).toEqual([{ mime: 'image/png', data: b64(Buffer.from([9, 9, 9])) }])
    expect(pesan.teks).not.toContain('Lampiran gambar:')
    expect(pesan.teks).toContain('--- lampiran: catatan.txt ---')
  })

  it('tanpa lampiran, teks pesan tidak berubah', () => {
    expect(susunPesanLampiran('halo', [], { kirimGambar: true })).toEqual({
      teks: 'halo',
      gambar: []
    })
  })
})
