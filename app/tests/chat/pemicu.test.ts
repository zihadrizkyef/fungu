/** Uji logika menu pemicu `/` dan `@` di kotak tulis (T-106). */
import { describe, expect, it } from 'vitest'
import type { PerintahClaude } from '../../src/shared/tipe'
import {
  bacaPemicu,
  pecahJalur,
  saringPerintah,
  sisipkanPilihan,
  sorotKueri
} from '../../src/renderer/chat/pemicu'

const p = (nama: string, grup: PerintahClaude['grup'], deskripsi = ''): PerintahClaude => ({
  nama,
  deskripsi,
  petunjuk: '',
  grup,
  asal: ''
})

describe('bacaPemicu', () => {
  it('mengenali / di awal pesan', () => {
    expect(bacaPemicu('/rev', 4)).toEqual({ jenis: '/', awal: 0, kueri: 'rev' })
  })

  it('tidak memicu / di tengah pesan atau di dalam jalur', () => {
    expect(bacaPemicu('halo /rev', 9)).toBeNull()
    expect(bacaPemicu('buka src/a', 10)).toBeNull()
    expect(bacaPemicu('1/2', 3)).toBeNull()
  })

  it('mengenali @ di awal atau setelah spasi dan baris baru', () => {
    expect(bacaPemicu('@kom', 4)).toEqual({ jenis: '@', awal: 0, kueri: 'kom' })
    expect(bacaPemicu('rapikan @pan', 12)).toEqual({ jenis: '@', awal: 8, kueri: 'pan' })
    expect(bacaPemicu('baris\n@a', 8)).toEqual({ jenis: '@', awal: 6, kueri: 'a' })
  })

  it('tidak memicu @ yang menempel di kata (surel)', () => {
    expect(bacaPemicu('aku@olsera', 10)).toBeNull()
  })

  it('memakai kata di kursor, bukan di akhir teks', () => {
    expect(bacaPemicu('@abc dan lainnya', 4)).toEqual({ jenis: '@', awal: 0, kueri: 'abc' })
    expect(bacaPemicu('@abc dan lainnya', 9)).toBeNull()
  })

  it('kueri kosong tetap memicu', () => {
    expect(bacaPemicu('', 0)).toBeNull()
    expect(bacaPemicu('/', 1)).toEqual({ jenis: '/', awal: 0, kueri: '' })
  })
})

describe('sisipkanPilihan', () => {
  it('mengganti kata pemicu dan menaruh kursor setelah spasi', () => {
    const teks = 'rapikan @pan dong'
    const pemicu = bacaPemicu(teks, 12)!
    expect(sisipkanPilihan(teks, pemicu, 12, 'app/PanelChat.tsx')).toEqual({
      teks: 'rapikan @app/PanelChat.tsx  dong',
      kursor: 27
    })
  })

  it('/perintah di awal pesan', () => {
    const pemicu = bacaPemicu('/rev', 4)!
    expect(sisipkanPilihan('/rev', pemicu, 4, 'review')).toEqual({
      teks: '/review ',
      kursor: 8
    })
  })
})

describe('saringPerintah', () => {
  const semua = [
    p('simplify', 'skill', 'Rapikan kode'),
    p('eng:debug', 'plugin', 'Debug terstruktur'),
    p('compact', 'perintah', 'Ringkas'),
    p('claude-design', 'skill', 'Mockup')
  ]

  it('tanpa kueri: urut Perintah, Skill, Plugin lalu abjad', () => {
    expect(saringPerintah(semua, '').map((x) => x.nama)).toEqual([
      'compact',
      'claude-design',
      'simplify',
      'eng:debug'
    ])
  })

  it('awalan nama lebih dulu dari deskripsi; nama setelah titik dua dihitung awalan', () => {
    expect(saringPerintah(semua, 'debug').map((x) => x.nama)).toEqual(['eng:debug'])
    expect(saringPerintah(semua, 'kode').map((x) => x.nama)).toEqual(['simplify'])
  })

  it('tidak cocok: kosong', () => {
    expect(saringPerintah(semua, 'zzz')).toEqual([])
  })
})

describe('pecahJalur dan sorotKueri', () => {
  it('memisahkan nama berkas dari foldernya', () => {
    expect(pecahJalur('app/src/a.ts')).toEqual({ nama: 'a.ts', folder: 'app/src/' })
    expect(pecahJalur('README.md')).toEqual({ nama: 'README.md', folder: '' })
  })

  it('menyorot bagian yang cocok tanpa peduli huruf besar', () => {
    expect(sorotKueri('PanelChat.tsx', 'chat')).toEqual(['Panel', 'Chat', '.tsx'])
    expect(sorotKueri('a.ts', 'zz')).toEqual(['a.ts', '', ''])
    expect(sorotKueri('a.ts', '')).toEqual(['a.ts', '', ''])
  })
})
