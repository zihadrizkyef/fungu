/** Uji kutip potongan percakapan ke komposer (T-129, A29). */
import { describe, expect, it } from 'vitest'
import {
  BATAS_KUTIPAN,
  BATAS_TEKS_KUTIPAN,
  adaIsiKirim,
  buangKutipan,
  cuplikKutipan,
  gabungKutipan,
  idEventDariItem,
  labelSumber,
  rapikanKutipan,
  susunKutipanMarkdown,
  tambahKutipan,
  waktuEventKeMs,
  type Kutipan
} from '../../src/renderer/chat/kutipan'
import { sasaranEsc } from '../../src/renderer/chat/komposer'

const kutip = (ubah: Partial<Kutipan> = {}): Kutipan => ({
  id: 'k1',
  teks: 'urutan antrean hanya di memori',
  peran: 'agent',
  waktu: new Date(2026, 10, 9, 14, 2).getTime(),
  ...ubah
})

describe('rapikanKutipan', () => {
  it('merapikan ujung baris dan memangkas baris kosong', () => {
    expect(rapikanKutipan('\n\n  halo   \ndunia\t\n\n')).toBe('  halo\ndunia')
    expect(rapikanKutipan('a\r\nb')).toBe('a\nb')
  })

  it('memotong potongan yang kepanjangan', () => {
    const hasil = rapikanKutipan('x'.repeat(BATAS_TEKS_KUTIPAN + 50))
    expect(hasil.length).toBeLessThanOrEqual(BATAS_TEKS_KUTIPAN + 2)
    expect(hasil.endsWith('…')).toBe(true)
  })
})

describe('cuplikKutipan', () => {
  it('satu baris, spasi dirapatkan, dipotong', () => {
    expect(cuplikKutipan('a\n\n  b   c')).toBe('a b c')
    expect(cuplikKutipan('x'.repeat(30), 10)).toBe('xxxxxxxxxx…')
    expect(cuplikKutipan('   ')).toBe('(kosong)')
  })
})

describe('labelSumber', () => {
  it('menyebut peran dan jam pesan sumber', () => {
    expect(labelSumber('kamu', new Date(2026, 10, 9, 14, 2).getTime())).toBe('Kamu · 14.02')
    expect(labelSumber('agent', new Date(2026, 10, 9, 9, 5).getTime())).toBe('Agent · 09.05')
  })

  it('balon yang masih bertumbuh memakai waktu sekarang', () => {
    expect(labelSumber('agent', null, new Date(2026, 10, 9, 21, 7).getTime())).toBe('Agent · 21.07')
  })
})

describe('idEventDariItem & waktuEventKeMs', () => {
  it('mengambil nomor event dari id item', () => {
    expect(idEventDariItem('e12')).toBe(12)
    expect(idEventDariItem('e12b0')).toBe(12)
    expect(idEventDariItem('e412d')).toBe(412)
    expect(idEventDariItem('hidup')).toBeNull()
    expect(idEventDariItem('k1')).toBeNull()
  })

  it('waktu SQLite (UTC) dibaca sebagai UTC, ISO apa adanya', () => {
    expect(waktuEventKeMs('2026-11-09 07:02:00')).toBe(Date.parse('2026-11-09T07:02:00Z'))
    expect(waktuEventKeMs('2026-11-09T07:02:00Z')).toBe(Date.parse('2026-11-09T07:02:00Z'))
    expect(waktuEventKeMs('')).toBeNull()
    expect(waktuEventKeMs('bukan waktu')).toBeNull()
  })
})

describe('tambahKutipan', () => {
  it('menambah potongan yang sudah dirapikan', () => {
    const hasil = tambahKutipan([], kutip({ teks: '  satu  \ndua\n' }))
    expect(hasil.pesan).toBeNull()
    expect(hasil.daftar).toHaveLength(1)
    expect(hasil.daftar[0].teks).toBe('  satu\ndua')
  })

  it('batas 8 kutipan ditegakkan dengan pesan', () => {
    let daftar: Kutipan[] = []
    for (let i = 0; i < BATAS_KUTIPAN; i++) {
      const hasil = tambahKutipan(daftar, kutip({ id: `k${i}`, teks: `potongan ${i}` }))
      expect(hasil.pesan).toBeNull()
      daftar = hasil.daftar
    }
    expect(daftar).toHaveLength(BATAS_KUTIPAN)
    const penuh = tambahKutipan(daftar, kutip({ id: 'k9', teks: 'potongan baru' }))
    expect(penuh.pesan).toBe(`Paling banyak ${BATAS_KUTIPAN} kutipan per pesan.`)
    expect(penuh.daftar).toHaveLength(BATAS_KUTIPAN)
  })

  it('potongan kembar tidak digandakan, potongan kosong ditolak', () => {
    const hasil = tambahKutipan([kutip()], kutip({ id: 'k2' }))
    expect(hasil.pesan).toBe('Potongan itu sudah ada di komposer.')
    expect(hasil.daftar).toHaveLength(1)
    const kosong = tambahKutipan([], kutip({ teks: '   \n\n' }))
    expect(kosong.pesan).toBe('Tidak ada teks yang dipilih.')
    expect(kosong.daftar).toHaveLength(0)
  })
})

describe('buangKutipan', () => {
  it('membuang satu kutipan lewat id', () => {
    const daftar = [kutip({ id: 'a' }), kutip({ id: 'b', teks: 'lain' })]
    expect(buangKutipan(daftar, 'a').map((k) => k.id)).toEqual(['b'])
    expect(buangKutipan(daftar, 'zzz')).toHaveLength(2)
  })
})

describe('susunKutipanMarkdown & gabungKutipan', () => {
  const saat = new Date(2026, 10, 9, 14, 2).getTime()

  it('satu kutipan jadi blok Kutipan Markdown dengan sumber tebal', () => {
    const blok = susunKutipanMarkdown([kutip({ teks: 'baris satu\nbaris dua' })], saat)
    expect(blok).toBe('> **Agent · 14.02**\n> baris satu\n> baris dua')
  })

  it('beberapa kutipan dipisah baris kutip kosong; baris kosong di dalam ikut dikutip', () => {
    const blok = susunKutipanMarkdown(
      [kutip({ id: 'a', peran: 'kamu', teks: 'a\n\nb' }), kutip({ id: 'b', teks: 'c' })],
      saat
    )
    expect(blok).toBe('> **Kamu · 14.02**\n> a\n>\n> b\n>\n> **Agent · 14.02**\n> c')
  })

  it('ditaruh di atas ketikan user', () => {
    const pesan = gabungKutipan('Jadi begitu, ya?', [kutip()], saat)
    expect(pesan.startsWith('> **Agent · 14.02**')).toBe(true)
    expect(pesan.endsWith('\n\nJadi begitu, ya?')).toBe(true)
  })

  it('tanpa kutipan, ketikan dibiarkan apa adanya', () => {
    expect(gabungKutipan('  halo  ', [], saat)).toBe('halo')
    expect(gabungKutipan('', [kutip()], saat).startsWith('> **Agent')).toBe(true)
    expect(gabungKutipan('', [], saat)).toBe('')
  })
})

describe('adaIsiKirim', () => {
  it('ketikan, lampiran, atau kutipan sama-sama cukup untuk mengirim', () => {
    expect(adaIsiKirim('', 0, 0)).toBe(false)
    expect(adaIsiKirim('  ', 0, 0)).toBe(false)
    expect(adaIsiKirim('halo', 0, 0)).toBe(true)
    expect(adaIsiKirim('', 1, 0)).toBe(true)
    expect(adaIsiKirim('', 0, 1)).toBe(true)
  })
})

describe('Esc dengan popover kutipan (A04 + A29)', () => {
  it('popover kutipan ditutup sebelum agent dihentikan', () => {
    expect(
      sasaranEsc({ pemicu: false, riwayat: false, kutipan: true, dialog: false, jalan: true })
    ).toBe('kutipan')
    expect(sasaranEsc({ pemicu: false, riwayat: false, dialog: false, jalan: true })).toBe(
      'hentikan'
    )
  })

  it('menu pemicu dan riwayat tetap lebih dulu', () => {
    expect(
      sasaranEsc({ pemicu: true, riwayat: true, kutipan: true, dialog: true, jalan: true })
    ).toBe('pemicu')
    expect(
      sasaranEsc({ pemicu: false, riwayat: true, kutipan: true, dialog: true, jalan: true })
    ).toBe('riwayat')
    // Tanpa lapisan dan agent diam: Esc tidak melakukan apa-apa.
    expect(sasaranEsc({ pemicu: false, riwayat: false, dialog: false, jalan: false })).toBe(
      'abaikan'
    )
  })
})
