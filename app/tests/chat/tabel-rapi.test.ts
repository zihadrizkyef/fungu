/** Uji pembacaan tabel dari AST + tulis ulang jadi Markdown/CSV (T-080). */
import { describe, expect, it } from 'vitest'
import type { Element, ElementContent } from 'hast'
import {
  bacaTabel,
  csvDariTabel,
  markdownDariTabel,
  namaBerkasCsv
} from '../../src/renderer/chat/tabel-rapi'

const teks = (value: string): ElementContent => ({ type: 'text', value })

const el = (tagName: string, children: ElementContent[] = []): Element => ({
  type: 'element',
  tagName,
  properties: {},
  children
})

/** Tabel GFM seperti hasil parse `react-markdown`: `thead > tr > th`, `tbody > tr > td`. */
function tabel(kepala: ElementContent[], ...data: ElementContent[][]): Element {
  const tr = (sel: ElementContent[], tag: 'th' | 'td'): Element =>
    el(
      'tr',
      sel.map((s) => el(tag, [s]))
    )
  return el('table', [
    el('thead', [tr(kepala, 'th')]),
    el(
      'tbody',
      data.map((r) => tr(r, 'td'))
    )
  ])
}

describe('bacaTabel', () => {
  it('membaca baris kepala dan semua baris data', () => {
    const simpul = tabel(
      [teks('Folder'), teks('Isi')],
      [teks('app/'), teks('kode')],
      [teks('gradle/'), teks('wrapper')]
    )
    expect(bacaTabel(simpul)).toEqual({
      kepala: ['Folder', 'Isi'],
      baris: [
        ['app/', 'kode'],
        ['gradle/', 'wrapper']
      ]
    })
  })

  it('teks di dalam kode, tebal, dan tautan ikut jadi teks sel', () => {
    const simpul = tabel(
      [el('strong', [teks('Berkas')])],
      [el('code', [teks('build.gradle.kts')])],
      [el('a', [teks('dokumentasi')])]
    )
    expect(bacaTabel(simpul)).toEqual({
      kepala: ['Berkas'],
      baris: [['build.gradle.kts'], ['dokumentasi']]
    })
  })

  it('baris baru, <br>, dan spasi berlebih dirapatkan jadi satu baris', () => {
    const simpul = el('table', [
      el('thead', [el('tr', [el('th', [teks('Isi')])])]),
      el('tbody', [
        el('tr', [el('td', [teks('baris satu'), el('br'), teks('  baris dua  ')])]),
        el('tr', [el('td', [teks('a\nb')])])
      ])
    ])
    expect(bacaTabel(simpul).baris).toEqual([['baris satu baris dua'], ['a b']])
  })

  it('tabel tanpa thead/tbody (baris tr langsung) tetap terbaca', () => {
    const simpul = el('table', [
      el('tr', [el('th', [teks('A')]), el('th', [teks('B')])]),
      el('tr', [el('td', [teks('1')]), el('td', [teks('2')])])
    ])
    expect(bacaTabel(simpul)).toEqual({ kepala: ['A', 'B'], baris: [['1', '2']] })
  })

  it('baris yang selnya kurang digenapkan sampai jumlah kolom', () => {
    const simpul = tabel([teks('A'), teks('B'), teks('C')], [teks('1')])
    expect(bacaTabel(simpul).baris).toEqual([['1', '', '']])
  })

  it('tabel kosong jadi kepala dan baris kosong', () => {
    expect(bacaTabel(el('table'))).toEqual({ kepala: [], baris: [] })
  })
})

describe('markdownDariTabel', () => {
  it('menulis baris kepala, baris pemisah, lalu semua baris data', () => {
    const isi = {
      kepala: ['Folder', 'Isi'],
      baris: [
        ['app/', 'kode Kotlin'],
        ['gradle/', 'wrapper']
      ]
    }
    expect(markdownDariTabel(isi)).toBe(
      ['| Folder | Isi |', '| --- | --- |', '| app/ | kode Kotlin |', '| gradle/ | wrapper |'].join(
        '\n'
      )
    )
  })

  it('pipa di dalam sel di-escape supaya tabelnya tidak pecah', () => {
    const hasil = markdownDariTabel({ kepala: ['Ekspresi'], baris: [['a || b']] })
    expect(hasil).toBe(['| Ekspresi |', '| --- |', '| a \\|\\| b |'].join('\n'))
  })

  it('sel yang kosong tetap jadi kolom, baris pendek digenapkan', () => {
    const hasil = markdownDariTabel({ kepala: ['A', 'B'], baris: [['1']] })
    expect(hasil).toBe(['| A | B |', '| --- | --- |', '| 1 |  |'].join('\n'))
  })

  it('tanpa kepala hasilnya kosong', () => {
    expect(markdownDariTabel({ kepala: [], baris: [] })).toBe('')
  })
})

describe('csvDariTabel', () => {
  it('setiap sel dibungkus kutip ganda, kutip di dalamnya jadi dua', () => {
    const isi = {
      kepala: ['Nama', 'Catatan'],
      baris: [
        ['"kutip"', 'pakai, koma'],
        ['dua\nbaris', '']
      ]
    }
    expect(csvDariTabel(isi)).toBe(
      ['"Nama","Catatan"', '"""kutip""","pakai, koma"', '"dua\nbaris",""', ''].join('\r\n')
    )
  })

  it('baris pendek digenapkan supaya kolomnya tetap sama', () => {
    expect(csvDariTabel({ kepala: ['A', 'B'], baris: [['1']] })).toBe(
      ['"A","B"', '"1",""', ''].join('\r\n')
    )
  })

  it('tanpa kepala hasilnya kosong', () => {
    expect(csvDariTabel({ kepala: [], baris: [] })).toBe('')
  })
})

describe('namaBerkasCsv', () => {
  it('memakai tanggal dan jam lokal', () => {
    expect(namaBerkasCsv(new Date(2026, 10, 5, 14, 32))).toBe('fungu-tabel-20261105-1432.csv')
  })
})
