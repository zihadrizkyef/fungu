/** Uji alat `openai_compat`: batas folder kerja, siapa yang perlu izin, dan eksekutor. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  detailPanggilan,
  jalankanAlat,
  pathAman,
  perluIzin,
  ringkasPanggilan
} from '../../../src/main/agent/openai/alat'

let akar: string

beforeEach(() => {
  akar = mkdtempSync(join(tmpdir(), 'fungu-alat-'))
})

afterEach(() => rmSync(akar, { recursive: true, force: true }))

describe('pathAman', () => {
  it('menerima path di dalam folder kerja dan menolak yang keluar', () => {
    expect(pathAman(akar, 'src/a.ts')).toBe(join(akar, 'src', 'a.ts'))
    expect(pathAman(akar, '../luar.txt')).toBeNull()
    expect(pathAman(akar, 'C:/Windows/system32')).toBeNull()
  })
})

describe('laber & izin', () => {
  it('hanya menulis dan menjalankan perintah yang minta izin', () => {
    expect(perluIzin('baca_berkas')).toBe(false)
    expect(perluIzin('tulis_berkas')).toBe(true)
    expect(perluIzin('jalankan_perintah')).toBe(true)
  })

  it('ringkasan dan detail enak dibaca', () => {
    expect(ringkasPanggilan('tulis_berkas', { path: 'a.txt' })).toBe('Tulis a.txt')
    expect(ringkasPanggilan('jalankan_perintah', { perintah: 'npm test' })).toBe(
      'Jalankan: npm test'
    )
    expect(detailPanggilan('tulis_berkas', { path: 'a.txt', isi: 'halo' })).toContain('halo')
    expect(detailPanggilan('baca_berkas', { path: 'a.txt' })).toBeNull()
  })
})

describe('jalankanAlat', () => {
  it('menulis lalu membaca berkas di dalam folder kerja', async () => {
    const tulis = await jalankanAlat('tulis_berkas', { path: 'sub/a.txt', isi: 'halo' }, akar)
    expect(tulis.galat).toBe(false)
    expect(readFileSync(join(akar, 'sub', 'a.txt'), 'utf8')).toBe('halo')
    const baca = await jalankanAlat('baca_berkas', { path: 'sub/a.txt' }, akar)
    expect(baca).toEqual({ keluaran: 'halo', galat: false })
    const daftar = await jalankanAlat('daftar_berkas', { path: 'sub' }, akar)
    expect(daftar.keluaran).toBe('a.txt')
  })

  it('menolak menulis di luar folder kerja', async () => {
    const hasil = await jalankanAlat('tulis_berkas', { path: '../jahat.txt', isi: 'x' }, akar)
    expect(hasil.galat).toBe(true)
    expect(hasil.keluaran).toContain('di luar folder kerja')
  })

  it('memberi pesan jelas bila chat belum punya folder kerja', async () => {
    const hasil = await jalankanAlat('baca_berkas', { path: 'a.txt' }, null)
    expect(hasil.galat).toBe(true)
    expect(hasil.keluaran).toContain('belum punya folder kerja')
  })
})
