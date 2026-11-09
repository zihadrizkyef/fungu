import { describe, expect, it } from 'vitest'
import { PemecahBaris, parseBaris } from '../../../src/main/agent/claude/parser'
import { BARIS_FIXTURE } from './fixture'

const parse = (k: string) => {
  const h = parseBaris(JSON.stringify(BARIS_FIXTURE[k]))
  if (!h.ok) throw new Error('harus ok')
  return h.event
}

describe('parseBaris', () => {
  it('memetakan tiap tipe ke jenis event Fungu', () => {
    expect(parse('init').jenis).toBe('sistem')
    expect(parse('delta').jenis).toBe('stream')
    expect(parse('teks').jenis).toBe('teks')
    expect(parse('thinking').jenis).toBe('thinking')
    expect(parse('toolUse').jenis).toBe('tool_use')
    expect(parse('toolResult').jenis).toBe('tool_result')
    expect(parse('kuota').jenis).toBe('kuota')
    expect(parse('hasil').jenis).toBe('hasil')
  })

  it('mengambil session_id, model (hanya init), dan parent_tool_use_id', () => {
    const init = parse('init')
    expect(init.sessionId).toBe('ses-abc')
    expect(init.model).toBe('claude-sonnet-5-5')
    expect(parse('teks').model).toBeNull()
    expect(parse('subagent').parentToolId).toBe('toolu_9')
    expect(parse('teks').parentToolId).toBeNull()
  })

  it('pesan user biasa (bukan tool_result) jadi pesan_user, content string pun aman', () => {
    const h = parseBaris('{"type":"user","message":{"role":"user","content":"halo"}}')
    expect(h.ok && h.event.jenis).toBe('pesan_user')
  })

  it('pesan "user" berblok dari CLI jadi suntikan, bukan pesan_user (T-117)', () => {
    const h = parseBaris(
      JSON.stringify({
        type: 'user',
        message: {
          role: 'user',
          content: [
            { type: 'text', text: 'Base directory for this skill: C:\\skills\\claude-design' }
          ]
        }
      })
    )
    expect(h.ok && h.event.jenis).toBe('suntikan')
  })

  it('tipe tak dikenal jadi "cli_lain" dan isi mentah tetap utuh', () => {
    const h = parseBaris('{"type":"masa_depan","x":1}')
    expect(h.ok && h.event.jenis).toBe('cli_lain')
    expect(h.ok && h.event.mentah).toEqual({ type: 'masa_depan', x: 1 })
  })

  it.each(['', '   ', 'bukan json', '{"rusak":', '123', '[1,2]', 'null'])(
    'menolak baris tak layak: %j',
    (baris) => {
      expect(parseBaris(baris).ok).toBe(false)
    }
  )

  it('tidak melempar untuk bentuk message yang aneh', () => {
    expect(parseBaris('{"type":"assistant","message":"x"}').ok).toBe(true)
    expect(parseBaris('{"type":"assistant","message":{"content":[null,1,{}]}}').ok).toBe(true)
  })
})

describe('PemecahBaris', () => {
  it('menahan potongan di tengah baris sampai newline datang', () => {
    const p = new PemecahBaris()
    expect(p.masuk('{"a":')).toEqual([])
    expect(p.masuk('1}\n{"b":2}\n{"c"')).toEqual(['{"a":1}', '{"b":2}'])
    expect(p.masuk(':3}\n')).toEqual(['{"c":3}'])
    expect(p.sisa()).toBeNull()
  })

  it('menerima CRLF dan melewati baris kosong', () => {
    const p = new PemecahBaris()
    expect(p.masuk('a\r\n\r\nb\n')).toEqual(['a', 'b'])
  })

  it('sisa() mengembalikan baris terakhir tanpa newline', () => {
    const p = new PemecahBaris()
    p.masuk('x\ny')
    expect(p.sisa()).toBe('y')
    expect(p.sisa()).toBeNull()
  })
})

describe('pesan CLI yang belum dikenali (T-122)', () => {
  const jenisDari = (o: object) => {
    const h = parseBaris(JSON.stringify(o))
    if (!h.ok) throw new Error('harus ok')
    return h.event.jenis
  }
  it('subtype system selain init dan tipe asing jadi cli_lain', () => {
    expect(jenisDari({ type: 'system', subtype: 'hook_started' })).toBe('cli_lain')
    expect(jenisDari({ type: 'system', subtype: 'subtype_masa_depan' })).toBe('cli_lain')
    expect(jenisDari({ type: 'tool_progress' })).toBe('cli_lain')
    expect(jenisDari({ type: 'jenis_masa_depan' })).toBe('cli_lain')
  })
  it('tanpa type tetap lain, init tetap sistem', () => {
    expect(jenisDari({ foo: 1 })).toBe('lain')
    expect(jenisDari({ type: 'system', subtype: 'init' })).toBe('sistem')
  })
})
