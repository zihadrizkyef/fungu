import { describe, expect, it } from 'vitest'
import { AWALAN_JEJAK_UI, bacaJejakUi, susunJejakUi } from '../../src/shared/jejak-ui'

describe('jejak UI', () => {
  it('susun lalu baca kembali, dengan dan tanpa id chat', () => {
    const pesan = susunJejakUi('beres-ditolak', 11, {
      adaDiSesi: false,
      jenisNode: null,
      sesiDimuat: 0
    })
    expect(pesan).toBe(
      `${AWALAN_JEJAK_UI} #11 beres-ditolak adaDiSesi=false jenisNode=- sesiDimuat=0`
    )
    expect(bacaJejakUi(pesan)).toEqual({
      chatId: 11,
      aksi: 'beres-ditolak',
      rinci: 'adaDiSesi=false jenisNode=- sesiDimuat=0'
    })
    expect(bacaJejakUi(susunJejakUi('toast', null, 'Belum ada chat. Coba lagi'))).toEqual({
      chatId: null,
      aksi: 'toast',
      rinci: 'Belum ada chat. Coba lagi'
    })
  })

  it('tanpa rinci tetap terbaca; pesan lain bukan jejak', () => {
    expect(bacaJejakUi(susunJejakUi('klik', 2))?.rinci).toBe('')
    expect(bacaJejakUi('galat biasa')).toBeNull()
    expect(bacaJejakUi(`${AWALAN_JEJAK_UI}rusak`)).toBeNull()
  })
})
