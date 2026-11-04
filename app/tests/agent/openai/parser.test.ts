/** Uji pengurai SSE `/chat/completions`: potongan bertahap, teks, tool call, token. */
import { describe, expect, it } from 'vitest'
import { PemecahSSE, uraiDataOpenai } from '../../../src/main/agent/openai/parser'

describe('PemecahSSE', () => {
  it('menggabungkan potongan yang terbelah di tengah baris', () => {
    const p = new PemecahSSE()
    expect(p.masuk('data: {"a"')).toEqual([])
    expect(p.masuk(':1}\n')).toEqual(['{"a":1}'])
  })

  it('mengabaikan baris kosong dan komentar, dan memegang sisa tanpa newline', () => {
    const p = new PemecahSSE()
    expect(p.masuk(': ping\n\ndata: [DONE]\n')).toEqual(['[DONE]'])
    expect(p.masuk('data: {"x":1}')).toEqual([])
    expect(p.sisaAkhir()).toBe('{"x":1}')
  })
})

describe('uraiDataOpenai', () => {
  it('teks dan alasan berpikir', () => {
    const d = uraiDataOpenai(
      JSON.stringify({ choices: [{ delta: { content: 'Halo', reasoning_content: 'hmm' } }] })
    )
    expect(d?.teks).toBe('Halo')
    expect(d?.pikiran).toBe('hmm')
  })

  it('potongan tool call menyimpan index, nama, dan argumen bertahap', () => {
    const d = uraiDataOpenai(
      JSON.stringify({
        choices: [
          {
            delta: {
              tool_calls: [
                { index: 0, id: 'c1', function: { name: 'baca_berkas', arguments: '{"pa' } }
              ]
            }
          }
        ]
      })
    )
    expect(d?.tool).toEqual({ index: 0, id: 'c1', nama: 'baca_berkas', argumen: '{"pa' })
  })

  it('finish_reason dan usage', () => {
    const d = uraiDataOpenai(
      JSON.stringify({
        choices: [{ delta: {}, finish_reason: 'tool_calls' }],
        usage: { prompt_tokens: 10, completion_tokens: 4 }
      })
    )
    expect(d?.selesai).toBe('tool_calls')
    expect(d?.token).toEqual({ masuk: 10, keluar: 4 })
  })

  it('mengabaikan [DONE], baris rusak, dan galat gateway', () => {
    expect(uraiDataOpenai('[DONE]')).toBeNull()
    expect(uraiDataOpenai('{bukan json')).toBeNull()
    expect(uraiDataOpenai(JSON.stringify({ error: { message: 'kunci salah' } }))).toBeNull()
    expect(uraiDataOpenai(JSON.stringify({ choices: [{ delta: {} }] }))).toBeNull()
  })
})
