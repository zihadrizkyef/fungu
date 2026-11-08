/** Jejak UI dari renderer (T-111) berpindah dari console halaman ke log harian dengan label chat. */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { BrowserWindow } from 'electron'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hentikanLog, mulaiLog } from '../../src/main/log/log'
import { pasangLogJendela } from '../../src/main/log/pasang'
import { susunJejakUi } from '../../src/shared/jejak-ui'

describe('pasangLogJendela: jejak UI', () => {
  let folder: string
  let kirim: (level: string, message: string) => void

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'fungu-jejak-'))
    mulaiLog(folder)
    const pendengar: Record<string, (...a: never[]) => void> = {}
    pasangLogJendela({
      webContents: { on: (n: string, f: (...a: never[]) => void) => (pendengar[n] = f) }
    } as unknown as BrowserWindow)
    kirim = (level, message) =>
      (pendengar['console-message'] as (e: unknown) => void)({
        level,
        message,
        sourceId: 'x',
        lineNumber: 1
      })
  })

  afterEach(() => {
    hentikanLog()
    rmSync(folder, { recursive: true, force: true })
  })

  const isiLog = (): string => readFileSync(join(folder, readdirSync(folder)[0]), 'utf8')

  it('jejak berid masuk sebagai INFO `ui chat #id`, tanpa id sebagai `ui`', () => {
    kirim('warning', susunJejakUi('beres-ditolak', 11, { adaDiSesi: false }))
    kirim('warning', susunJejakUi('toast', null, 'Belum ada chat'))
    const isi = isiLog()
    expect(isi).toContain('[INFO] ui chat #11  beres-ditolak adaDiSesi=false')
    expect(isi).toContain('[INFO] ui  toast Belum ada chat')
    expect(isi).not.toContain('[WARN] renderer')
  })

  it('warning biasa tetap dicatat sebagai renderer', () => {
    kirim('warning', 'sesuatu aneh')
    expect(isiLog()).toContain('[WARN] renderer  sesuatu aneh')
  })
})
