import { describe, expect, it } from 'vitest'
import type { EventChat } from '@shared/tipe'
import { durasiBerpikir, teksLama } from '../../src/renderer/chat/berpikir'

/** Event palsu dengan waktu tersimpan. */
function ev(id: number, jenis: string, waktu: string): EventChat {
  return { id, node_id: 1, jenis, isi: '{}', parent_tool_id: null, waktu }
}

describe('durasiBerpikir (B15)', () => {
  it('lama berpikir = dari thinking pertama sampai event teks berikutnya', () => {
    const events = [
      ev(1, 'pesan_user', '2026-11-10 02:00:00'),
      ev(2, 'thinking', '2026-11-10 02:00:10'),
      ev(3, 'teks', '2026-11-10 02:00:22')
    ]
    expect(durasiBerpikir(events).get(2)).toBe(12)
  })

  it('beberapa thinking berurutan sama-sama dapat durasi rentetannya', () => {
    const events = [
      ev(1, 'thinking', '2026-11-10 02:00:00'),
      ev(2, 'thinking', '2026-11-10 02:00:05'),
      ev(3, 'tool_use', '2026-11-10 02:00:30')
    ]
    const peta = durasiBerpikir(events)
    expect(peta.get(1)).toBe(30)
    expect(peta.get(2)).toBe(30)
  })

  it('event stream/kuota di tengah tidak memotong rentetan berpikir', () => {
    const events = [
      ev(1, 'thinking', '2026-11-10 02:00:00'),
      ev(2, 'stream', '2026-11-10 02:00:04'),
      ev(3, 'teks', '2026-11-10 02:00:09')
    ]
    expect(durasiBerpikir(events).get(1)).toBe(9)
  })

  it('thinking tanpa penutup (ujung riwayat) tidak punya durasi', () => {
    const events = [ev(1, 'thinking', '2026-11-10 02:00:00')]
    expect(durasiBerpikir(events).get(1)).toBeUndefined()
  })

  it('waktu kosong atau aneh diabaikan diam-diam', () => {
    const events = [
      ev(1, 'thinking', ''),
      ev(2, 'teks', '2026-11-10 02:00:10'),
      ev(3, 'thinking', 'bukan waktu'),
      ev(4, 'teks', '2026-11-10 02:00:20')
    ]
    expect(durasiBerpikir(events).get(1)).toBeUndefined()
    expect(durasiBerpikir(events).get(3)).toBeUndefined()
  })
})

describe('teksLama', () => {
  it('detik dan menit', () => {
    expect(teksLama(12)).toBe('12 dtk')
    expect(teksLama(0)).toBe('0 dtk')
    expect(teksLama(80)).toBe('1,3 mnt')
    expect(teksLama(-1)).toBe('')
  })
})
