/** Uji pemasangan log proses (T-097): console.* dan event kendala agent benar-benar sampai ke berkas. */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { umumkanEvent } from '../../src/main/agent/arus-event'
import { hentikanLog, mulaiLog } from '../../src/main/log/log'
import { pasangLogProses } from '../../src/main/log/pasang'

describe('pasangLogProses', () => {
  let folder: string
  const warnAsli = console.warn
  const errorAsli = console.error
  let pendengarAwal: { rejection: unknown[]; monitor: unknown[] }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'fungu-pasang-'))
    pendengarAwal = {
      rejection: process.listeners('unhandledRejection'),
      monitor: process.listeners('uncaughtExceptionMonitor')
    }
    mulaiLog(folder)
    // Diam di terminal test; yang dicek hanya isi berkas.
    console.warn = vi.fn()
    console.error = vi.fn()
    pasangLogProses()
  })

  afterEach(() => {
    console.warn = warnAsli
    console.error = errorAsli
    for (const fn of process.listeners('unhandledRejection')) {
      if (!pendengarAwal.rejection.includes(fn)) process.off('unhandledRejection', fn)
    }
    for (const fn of process.listeners('uncaughtExceptionMonitor')) {
      if (!pendengarAwal.monitor.includes(fn)) process.off('uncaughtExceptionMonitor', fn)
    }
    hentikanLog()
    rmSync(folder, { recursive: true, force: true })
  })

  const isiLog = (): string => {
    const [berkas] = readdirSync(folder)
    return berkas ? readFileSync(join(folder, berkas), 'utf8') : ''
  }

  it('console.error dan console.warn dicatat, dan console aslinya tetap dipanggil', () => {
    const palsuError = console.error as unknown as ReturnType<typeof vi.fn>
    console.error('Arsip otomatis gagal:', new Error('disk penuh'))
    console.warn('peringatan %s', 'kecil')
    expect(palsuError).toBeDefined()
    const isi = isiLog()
    expect(isi).toContain('[ERROR] console  Arsip otomatis gagal:')
    expect(isi).toContain('disk penuh')
    expect(isi).toContain('[WARN] console  peringatan kecil')
  })

  it('event error/belum_login dari agent dicatat dengan id chat; event biasa tidak', () => {
    umumkanEvent({
      nodeId: 3,
      jenis: 'error',
      isi: '{"kode":1,"stderr":"OAuth session expired api_key=abc123"}',
      parentToolId: null,
      tersimpan: null
    })
    umumkanEvent({
      nodeId: 4,
      jenis: 'belum_login',
      isi: '{}',
      parentToolId: null,
      tersimpan: null
    })
    umumkanEvent({ nodeId: 5, jenis: 'teks', isi: 'halo', parentToolId: null, tersimpan: null })
    const isi = isiLog()
    expect(isi).toContain('[ERROR] agent chat #3  event error:')
    expect(isi).toContain('OAuth session expired')
    expect(isi).not.toContain('abc123') // rahasia disamarkan
    expect(isi).toContain('agent chat #4  event belum_login')
    expect(isi).not.toContain('chat #5')
  })
})
