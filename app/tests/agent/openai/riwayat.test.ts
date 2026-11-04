/** Uji penyusun riwayat percakapan `openai_compat` dari tabel event. */
import { describe, expect, it } from 'vitest'
import type { EventChat } from '../../../src/shared/tipe'
import { susunRiwayat } from '../../../src/main/agent/openai/riwayat'

let urut = 0
const ev = (jenis: string, isi: unknown): EventChat => ({
  id: ++urut,
  node_id: 1,
  jenis,
  isi: JSON.stringify(isi),
  parent_tool_id: null,
  waktu: ''
})

const user = (teks: string) =>
  ev('pesan_user', { type: 'user', message: { role: 'user', content: teks } })
const teks = (isi: string) =>
  ev('teks', {
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'text', text: isi }] }
  })
const toolUse = (id: string, nama: string, masukan: Record<string, unknown>) =>
  ev('tool_use', {
    type: 'assistant',
    message: {
      role: 'assistant',
      content: [{ type: 'tool_use', id, name: nama, input: masukan }]
    }
  })
const toolHasil = (id: string, isi: string) =>
  ev('tool_result', {
    type: 'user',
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: id, content: isi, is_error: false }]
    }
  })

describe('susunRiwayat', () => {
  it('menggabungkan teks dan tool call satu giliran jadi satu pesan assistant', () => {
    const hasil = susunRiwayat([
      user('baca a.txt'),
      teks('Bentar, kubaca dulu.'),
      toolUse('c1', 'baca_berkas', { path: 'a.txt' }),
      toolHasil('c1', 'isi berkas')
    ])
    expect(hasil).toHaveLength(3)
    expect(hasil[1]).toEqual({
      role: 'assistant',
      content: 'Bentar, kubaca dulu.',
      tool_calls: [
        {
          id: 'c1',
          type: 'function',
          function: { name: 'baca_berkas', arguments: '{"path":"a.txt"}' }
        }
      ]
    })
    expect(hasil[2]).toEqual({ role: 'tool', tool_call_id: 'c1', content: 'isi berkas' })
  })

  it('membuang giliran lama yang terpotong supaya mulai dari pesan user', () => {
    const hasil = susunRiwayat([toolHasil('c9', 'sisa'), teks('potongan'), user('halo')])
    expect(hasil).toEqual([{ role: 'user', content: 'halo' }])
  })

  it('mengabaikan event yang tidak relevan dan isi rusak', () => {
    const rusak: EventChat = { ...user('x'), isi: '{bukan json' }
    expect(susunRiwayat([user('halo'), rusak, ev('sistem', { subtype: 'init' })])).toEqual([
      { role: 'user', content: 'halo' }
    ])
  })
})
