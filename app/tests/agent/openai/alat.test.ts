/** Uji alat `openai_compat`: batas folder kerja, siapa yang perlu izin, dan eksekutor. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  detailPanggilan,
  jalankanAlat,
  keputusanIzin,
  pathAman,
  perluIzin,
  ringkasPanggilan
} from '../../../src/main/agent/openai/alat'
import type { ModeIzinSesi } from '../../../src/main/agent/mode-izin'

const DAFTAR_MODE: readonly ModeIzinSesi[] = [
  'auto',
  'tanya_dulu',
  'terima_edit',
  'rencana',
  'bypass'
]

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

describe('keputusanIzin (mode izin sesi)', () => {
  it('membaca selalu boleh di semua mode', () => {
    for (const mode of DAFTAR_MODE) {
      expect(keputusanIzin(mode, 'baca_berkas')).toBe('boleh')
      expect(keputusanIzin(mode, 'daftar_berkas')).toBe('boleh')
    }
  })

  it('Manual menanya untuk tulis dan perintah', () => {
    expect(keputusanIzin('tanya_dulu', 'tulis_berkas')).toBe('tanya')
    expect(keputusanIzin('tanya_dulu', 'jalankan_perintah')).toBe('tanya')
  })

  it('Accept edits: tulis langsung jalan, perintah tetap ditanya', () => {
    expect(keputusanIzin('terima_edit', 'tulis_berkas')).toBe('boleh')
    expect(keputusanIzin('terima_edit', 'jalankan_perintah')).toBe('tanya')
  })

  it('Plan menolak tulis dan perintah', () => {
    expect(keputusanIzin('rencana', 'tulis_berkas')).toBe('tolak')
    expect(keputusanIzin('rencana', 'jalankan_perintah')).toBe('tolak')
  })

  it('Auto dan Bypass tidak menanya, mode tak dikenal kembali ke Manual', () => {
    for (const mode of ['auto', 'bypass'] as const) {
      expect(keputusanIzin(mode, 'tulis_berkas')).toBe('boleh')
      expect(keputusanIzin(mode, 'jalankan_perintah')).toBe('boleh')
    }
    expect(keputusanIzin('ngawur' as never, 'tulis_berkas')).toBe('tanya')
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
