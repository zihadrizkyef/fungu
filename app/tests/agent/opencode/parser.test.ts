import { describe, expect, it } from 'vitest'
import { biayaLangkah, parseBarisOpencode } from '../../../src/main/agent/opencode/parser'
import { exeDariShim, cariOpencode } from '../../../src/main/agent/opencode/perintah'
import { petakanStatus } from '../../../src/main/agent/status'
import { BARIS_OC } from './fixture'

const urai = (k: string) => {
  const h = parseBarisOpencode(JSON.stringify(BARIS_OC[k]))
  if (!h.ok) throw new Error('harus ok')
  return h.event
}

describe('parseBarisOpencode', () => {
  it('memetakan tipe baris ke jenis event Fungu', () => {
    expect(urai('mulai').jenis).toBe('sistem')
    expect(urai('teks').jenis).toBe('teks')
    expect(urai('thinking').jenis).toBe('thinking')
    expect(urai('tool').jenis).toBe('tool_use')
    expect(urai('selesaiTool').jenis).toBe('sistem')
    expect(urai('selesai').jenis).toBe('hasil')
    expect(urai('error').jenis).toBe('error')
  })

  it('mengambil sessionID, dan menganggap string kosong sebagai tidak ada', () => {
    expect(urai('teks').sessionId).toBe('ses_abc')
    expect(urai('error').sessionId).toBeNull()
  })

  it('tipe asing → lain; baris rusak, kosong, atau bukan objek → ok:false', () => {
    const asing = parseBarisOpencode('{"type":"aneh"}')
    expect(asing.ok && asing.event.jenis).toBe('lain')
    for (const b of ['', '  ', 'bukan json', '[1]', '"x"']) {
      expect(parseBarisOpencode(b).ok).toBe(false)
    }
  })

  it('step_finish tanpa part tetap dianggap akhir giliran', () => {
    const h = parseBarisOpencode('{"type":"step_finish"}')
    expect(h.ok && h.event.jenis).toBe('hasil')
  })
})

describe('biayaLangkah', () => {
  it('membaca cost dari step_finish saja', () => {
    expect(biayaLangkah(BARIS_OC.selesai as Record<string, unknown>)).toBe(0.02)
    expect(biayaLangkah(BARIS_OC.teks as Record<string, unknown>)).toBe(0)
    expect(biayaLangkah({ type: 'step_finish', part: { cost: 'x' } })).toBe(0)
  })
})

describe('pemetaan status lewat petakanStatus', () => {
  const ev = (k: string) => ({ tipe: 'event', event: urai(k) }) as const
  it('kerja → jalan, langkah akhir → nunggu, error → kendala', () => {
    expect(petakanStatus('nunggu', ev('teks'))).toBe('jalan')
    expect(petakanStatus('jalan', ev('tool'))).toBeNull()
    expect(petakanStatus('jalan', ev('selesaiTool'))).toBeNull()
    expect(petakanStatus('jalan', ev('selesai'))).toBe('nunggu')
    expect(petakanStatus('jalan', ev('error'))).toBe('kendala')
  })
  it('beres tidak diubah agent (K-11)', () => {
    expect(petakanStatus('beres', ev('error'))).toBeNull()
  })
})

describe('mencari binary opencode', () => {
  const shim = '@ECHO off\r\n"%dp0%\\node_modules\\@opencode\\cli\\bin\\opencode.exe"   %*\r\n'

  it('membaca path .exe dari shim npm', () => {
    expect(exeDariShim(shim, 'C:\\npm')).toMatch(/opencode\.exe$/)
    expect(exeDariShim('tidak ada exe', 'C:\\npm')).toBeNull()
  })

  it('Windows: memakai .exe di balik opencode.cmd; platform lain: nama biasa', () => {
    const ada = (p: string) => /opencode\.cmd$|cli[\\/]bin[\\/]opencode\.exe$/.test(p)
    const hasil = cariOpencode({
      platform: 'win32',
      path: 'C:\\x;C:\\npm',
      ada: (p) => p.includes('npm') && ada(p),
      baca: () => shim
    })
    expect(hasil).toMatch(/npm.*opencode\.exe$/)
    expect(cariOpencode({ platform: 'linux' })).toBe('opencode')
    expect(cariOpencode({ platform: 'win32', path: '', ada: () => false })).toBe('opencode')
  })
})
