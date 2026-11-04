import { describe, expect, it } from 'vitest'
import {
  galatBelumLogin,
  parseBarisCommandcode,
  pesanGalat
} from '../../../src/main/agent/commandcode/parser'
import { cariCommandcode, skripDariShim } from '../../../src/main/agent/commandcode/perintah'
import { petakanStatus } from '../../../src/main/agent/status'
import { BARIS_CC } from './fixture'

const urai = (k: string) => {
  const h = parseBarisCommandcode(JSON.stringify(BARIS_CC[k]))
  if (!h.ok) throw new Error('harus ok')
  return h.event
}

describe('parseBarisCommandcode', () => {
  it('memetakan tipe event ke jenis event Fungu', () => {
    const peta: Record<string, string> = {
      mulai: 'sistem',
      turn: 'sistem',
      modelMulai: 'sistem',
      jejak: 'sistem',
      delta: 'stream',
      thinking: 'thinking',
      toolAntre: 'tool_use',
      toolJalan: 'sistem',
      toolSelesai: 'tool_result',
      toolGalat: 'tool_result',
      runError: 'error',
      runEndGalat: 'sistem',
      runEndOk: 'sistem',
      hasilOk: 'hasil',
      hasilGalat: 'hasil'
    }
    for (const [k, jenis] of Object.entries(peta)) expect(urai(k).jenis, k).toBe(jenis)
  })

  it('mengambil sessionId (dari event atau baris result) dan model', () => {
    expect(urai('mulai').sessionId).toBe('ses-1')
    expect(urai('hasilOk').sessionId).toBe('ses-1')
    expect(urai('delta').sessionId).toBeNull()
    expect(urai('modelMulai').model).toBe('meituan/LongCat-2.0:free')
    expect(urai('mulai').model).toBeNull()
  })

  it('run_end: nextState (riwayat pesan besar) dibuang, sessionId dipertahankan', () => {
    const mentah = JSON.stringify(urai('runEndGalat').mentah)
    expect(mentah).not.toContain('messages')
    expect(mentah).toContain('ses-1')
  })

  it('toleran: baris kosong/rusak/bukan objek → ok false; tipe tak dikenal → lain', () => {
    expect(parseBarisCommandcode('').ok).toBe(false)
    expect(parseBarisCommandcode('bukan json').ok).toBe(false)
    expect(parseBarisCommandcode('[1]').ok).toBe(false)
    const h = parseBarisCommandcode('{"type":"event","event":{"type":"baru_sekali"}}')
    expect(h.ok && h.event.jenis).toBe('lain')
    const h2 = parseBarisCommandcode('{"foo":1}')
    expect(h2.ok && h2.event.jenis).toBe('lain')
  })

  it('pesanGalat dan galatBelumLogin', () => {
    expect(pesanGalat(urai('runError').mentah)).toContain('401')
    expect(pesanGalat(urai('hasilGalat').mentah)).toContain('Authentication failed')
    expect(pesanGalat(urai('hasilOk').mentah)).toBeNull()
    expect(pesanGalat(urai('delta').mentah)).toBeNull()
    expect(galatBelumLogin(pesanGalat(urai('runError').mentah) ?? '')).toBe(true)
    expect(galatBelumLogin('Please run "cmdc login" first')).toBe(true)
    expect(galatBelumLogin('rate limited')).toBe(false)
  })

  it('status lewat petakanStatus: delta → jalan, run_error → kendala, result sukses → nunggu', () => {
    expect(petakanStatus('nunggu', { tipe: 'event', event: urai('delta') })).toBe('jalan')
    expect(petakanStatus('jalan', { tipe: 'event', event: urai('runError') })).toBe('kendala')
    // run_end setelah run_error tidak menghapus kendala
    expect(petakanStatus('kendala', { tipe: 'event', event: urai('runEndGalat') })).toBeNull()
    expect(petakanStatus('jalan', { tipe: 'event', event: urai('hasilOk') })).toBe('nunggu')
    expect(petakanStatus('jalan', { tipe: 'event', event: urai('hasilGalat') })).toBe('kendala')
  })
})

describe('cariCommandcode', () => {
  const shim =
    '@ECHO off\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\command-code\\dist\\index.mjs" %*\r\n'

  it('skripDariShim mengambil skrip yang dipanggil shim', () => {
    expect(skripDariShim(shim, 'C:\\npm')).toMatch(/command-code.dist.index\.mjs$/)
    expect(skripDariShim('@echo off', 'C:\\npm')).toBeNull()
  })

  it('Windows: node + skrip dari shim; selain itu cadangan', () => {
    const hasil = cariCommandcode({
      platform: 'win32',
      path: 'C:\\x;C:\\npm',
      ada: (p) => p.includes('npm') && !p.endsWith('.exe'),
      baca: () => shim
    })
    expect(hasil.perintah).toBe('node')
    expect(hasil.argsAwal[0]).toMatch(/npm.*index\.mjs$/)
    expect(cariCommandcode({ platform: 'linux' })).toEqual({
      perintah: 'commandcode',
      argsAwal: []
    })
    expect(cariCommandcode({ platform: 'win32', path: '', ada: () => false }).perintah).toBe(
      'commandcode'
    )
  })
})
