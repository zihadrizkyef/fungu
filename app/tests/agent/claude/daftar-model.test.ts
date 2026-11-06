import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import {
  ambilDaftarModelClaude,
  barisInisialisasi,
  uraiBarisModel
} from '../../../src/main/agent/claude/daftar-model'
import type { ProsesAnak } from '../../../src/main/agent/claude/adapter'

const balasan = (models: unknown): string =>
  JSON.stringify({
    type: 'control_response',
    response: { subtype: 'success', request_id: 'daftar-model', response: { models } }
  })

const MODEL = [
  { value: 'default', displayName: 'Default', supportsEffort: true },
  {
    value: 'opus',
    displayName: 'Opus 5.5',
    description: 'Terbaik',
    supportsEffort: true,
    supportedEffortLevels: ['low', 'high', 'ultra']
  },
  { value: 'claude-haiku-4-5-20251001', displayName: 'Haiku 4.5' }
]

describe('uraiBarisModel', () => {
  it('mengambil nilai, nama, dan effort; melewati "default" dan level asing', () => {
    expect(uraiBarisModel(balasan(MODEL))).toEqual([
      { nilai: 'opus', label: 'Opus 5.5', deskripsi: 'Terbaik', effort: ['low', 'high'] },
      { nilai: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5', deskripsi: '', effort: [] }
    ])
  })

  it('baris lain atau bentuk rusak menghasilkan null', () => {
    expect(uraiBarisModel('bukan json')).toBeNull()
    expect(uraiBarisModel(JSON.stringify({ type: 'system' }))).toBeNull()
    expect(uraiBarisModel(balasan('x'))).toBeNull()
    expect(uraiBarisModel(balasan([]))).toBeNull()
  })

  it('permintaan awal adalah satu baris NDJSON initialize', () => {
    const baris = barisInisialisasi()
    expect(baris.endsWith('\n')).toBe(true)
    expect(JSON.parse(baris).request.subtype).toBe('initialize')
  })
})

type ProsesUji = ProsesAnak & EventEmitter & { stdoutPalsu: PassThrough; ditulis: string[] }

function prosesPalsu(): ProsesUji {
  const e = new EventEmitter()
  const stdout = new PassThrough()
  const stdin = new PassThrough()
  const ditulis: string[] = []
  stdin.on('data', (d: Buffer) => ditulis.push(d.toString()))
  return Object.assign(e, {
    stdin,
    stdout,
    stderr: new PassThrough(),
    kill: () => true,
    stdoutPalsu: stdout,
    ditulis
  }) as never
}

describe('ambilDaftarModelClaude', () => {
  it('mengirim initialize lalu mengembalikan daftar dari balasan', async () => {
    const p = prosesPalsu()
    const hasil = ambilDaftarModelClaude({ bukaFn: () => p, batasMs: 5000 })
    p.stdoutPalsu.write('{"type":"system"}\n' + balasan(MODEL) + '\n')
    expect((await hasil)?.map((m) => m.nilai)).toEqual(['opus', 'claude-haiku-4-5-20251001'])
    expect(p.ditulis.join('')).toContain('initialize')
  })

  it('null bila proses mati tanpa balasan atau lewat batas waktu', async () => {
    const mati = prosesPalsu()
    const a = ambilDaftarModelClaude({ bukaFn: () => mati })
    mati.emit('close', 1, null)
    expect(await a).toBeNull()

    vi.useFakeTimers()
    const diam = prosesPalsu()
    const b = ambilDaftarModelClaude({ bukaFn: () => diam, batasMs: 1000 })
    await vi.advanceTimersByTimeAsync(1001)
    expect(await b).toBeNull()
    vi.useRealTimers()
  })
})
