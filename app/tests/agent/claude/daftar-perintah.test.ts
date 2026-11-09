/** Uji pengurai daftar perintah dari balasan `initialize` CLI (T-106) dan subagent-nya (T-130). */
import { describe, expect, it } from 'vitest'
import {
  uraiBarisPemicu,
  uraiBarisPerintah,
  uraiBarisSubagent
} from '../../../src/main/agent/claude/daftar-perintah'

const balasan = (commands: unknown): string =>
  JSON.stringify({ type: 'control_response', response: { response: { commands } } })

const balasanIsi = (isi: Record<string, unknown>): string =>
  JSON.stringify({ type: 'control_response', response: { response: isi } })

describe('uraiBarisPerintah', () => {
  it('mengelompokkan: bawaan → perintah, ada titik dua → plugin, sisanya skill', () => {
    const hasil = uraiBarisPerintah(
      balasan([
        { name: 'compact', description: 'Ringkas', argumentHint: '<teks>', builtin: true },
        { name: 'simplify', description: 'Rapikan kode', argumentHint: '' },
        { name: 'engineering:debug', description: '(engineering) Debug' }
      ])
    )
    expect(hasil).toEqual([
      {
        nama: 'compact',
        deskripsi: 'Ringkas',
        petunjuk: '<teks>',
        grup: 'perintah',
        asal: 'bawaan'
      },
      { nama: 'simplify', deskripsi: 'Rapikan kode', petunjuk: '', grup: 'skill', asal: '' },
      {
        nama: 'engineering:debug',
        deskripsi: '(engineering) Debug',
        petunjuk: '',
        grup: 'plugin',
        asal: 'engineering'
      }
    ])
  })

  it('membuang perintah bawaan yang tidak cocok dipanggil dari pesan biasa', () => {
    const hasil = uraiBarisPerintah(
      balasan([
        { name: 'clear', builtin: true },
        { name: 'model', builtin: true },
        { name: 'review', builtin: true }
      ])
    )
    expect(hasil?.map((x) => x.nama)).toEqual(['review'])
  })

  it('nama ganda hanya diambil sekali', () => {
    const hasil = uraiBarisPerintah(balasan([{ name: 'a' }, { name: 'a' }]))
    expect(hasil).toHaveLength(1)
  })

  it('baris lain atau bentuk tak dikenal: null', () => {
    expect(uraiBarisPerintah('bukan json')).toBeNull()
    expect(uraiBarisPerintah(JSON.stringify({ type: 'system' }))).toBeNull()
    expect(
      uraiBarisPerintah(JSON.stringify({ type: 'control_response', response: { response: {} } }))
    ).toBeNull()
  })
})

describe('uraiBarisSubagent', () => {
  it('membaca name, description, dan model dari `agents`', () => {
    expect(
      uraiBarisSubagent(
        balasanIsi({
          agents: [
            { name: 'code-reviewer', description: 'Tinjau diff', model: 'inherit' },
            { name: 'test-runner', description: 'Jalankan tes' }
          ]
        })
      )
    ).toEqual([
      { nama: 'code-reviewer', deskripsi: 'Tinjau diff', model: 'inherit' },
      { nama: 'test-runner', deskripsi: 'Jalankan tes', model: '' }
    ])
  })

  it('nama ganda hanya sekali; tanpa `agents` atau baris lain: null', () => {
    expect(uraiBarisSubagent(balasanIsi({ agents: [{ name: 'a' }, { name: 'a' }] }))).toHaveLength(
      1
    )
    expect(uraiBarisSubagent(balasanIsi({ commands: [] }))).toBeNull()
    expect(uraiBarisSubagent('bukan json')).toBeNull()
  })
})

describe('uraiBarisPemicu', () => {
  it('membaca perintah dan subagent dari balasan yang sama', () => {
    const hasil = uraiBarisPemicu(
      balasanIsi({
        commands: [{ name: 'claude-design', description: 'Mockup' }],
        agents: [{ name: 'Explore', description: 'Cari kode' }]
      })
    )
    expect(hasil?.perintah?.map((p) => p.grup)).toEqual(['skill'])
    expect(hasil?.subagent?.map((a) => a.nama)).toEqual(['Explore'])
  })

  it('hanya salah satu ada tetap dibaca; tanpa keduanya: null', () => {
    expect(uraiBarisPemicu(balasanIsi({ agents: [{ name: 'Plan' }] }))?.perintah).toBeNull()
    expect(uraiBarisPemicu(balasanIsi({ commands: [{ name: 'x' }] }))?.subagent).toBeNull()
    expect(uraiBarisPemicu(balasanIsi({}))).toBeNull()
  })
})
