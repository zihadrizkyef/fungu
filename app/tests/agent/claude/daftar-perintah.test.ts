/** Uji pengurai daftar perintah dari balasan `initialize` CLI (T-106). */
import { describe, expect, it } from 'vitest'
import { uraiBarisPerintah } from '../../../src/main/agent/claude/daftar-perintah'

const balasan = (commands: unknown): string =>
  JSON.stringify({ type: 'control_response', response: { response: { commands } } })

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
