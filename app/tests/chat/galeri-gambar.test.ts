/** Uji pengelompokan gambar di jawaban agent + pratinjau (T-081). */
import { describe, expect, it } from 'vitest'
import type { Element, ElementContent } from 'hast'
import {
  ALASAN_DI_LUAR_FOLDER,
  ALASAN_JARINGAN,
  ALASAN_TANPA_FOLDER,
  ZOOM_MAKS,
  batasiZoom,
  bersihkanUrlJawaban,
  bacaSumberGambar,
  gambarDalamBlok,
  gambarDariJalurDalamBlok,
  gambarDariNode,
  gambarDariSumber,
  indeksBerikut,
  jalurGambarDiLuarFolder,
  keteranganGambar,
  labelGaleri,
  namaBerkasGambar,
  persenZoom,
  rapatkanGambarBerurutan,
  urlDariJalur,
  zoomBerikut,
  zoomDariRoda
} from '../../src/renderer/chat/galeri-gambar'
import { jalurDariUrlFile } from '../../src/shared/gambar'

const teks = (value: string): ElementContent => ({ type: 'text', value })

const el = (
  tagName: string,
  children: ElementContent[] = [],
  properties: Element['properties'] = {}
): Element => ({ type: 'element', tagName, properties, children })

const img = (src: string, alt = '', title?: string): Element =>
  el('img', [], title === undefined ? { src, alt } : { src, alt, title })

const PNG = 'data:image/png;base64,iVBORw0KGgo='
const FOLDER = 'C:\\Proyek\\Chat'

describe('gambarDalamBlok', () => {
  it('mengumpulkan gambar yang jadi isi paragraf, tanpa teks lain', () => {
    const isi = gambarDalamBlok(
      el('p', [teks(' '), img('a.png', 'pertama'), teks('\n'), img('b.png', 'kedua')]),
      FOLDER
    )
    expect(isi?.map((g) => g.alt)).toEqual(['pertama', 'kedua'])
    expect(isi?.map((g) => g.tampil)).toEqual([
      'file:///C:/Proyek/Chat/a.png',
      'file:///C:/Proyek/Chat/b.png'
    ])
  })

  it('menerima `<br>` sebagai pemisah gambar', () => {
    const isi = gambarDalamBlok(el('p', [img(PNG), el('br'), img(PNG)]), FOLDER)
    expect(isi).toHaveLength(2)
  })

  it('paragraf bercampur teks tetap paragraf biasa', () => {
    expect(gambarDalamBlok(el('p', [teks('Lihat: '), img('a.png')]), FOLDER)).toBeNull()
    expect(gambarDalamBlok(el('p', [img('a.png'), teks('sesudahnya')]), FOLDER)).toBeNull()
  })

  it('tidak menganggap elemen lain (mis. tautan berisi gambar) sebagai galeri', () => {
    expect(gambarDalamBlok(el('p', [el('a', [img('a.png')])]), FOLDER)).toBeNull()
    expect(gambarDalamBlok(el('p', [teks('   ')]), FOLDER)).toBeNull()
    expect(gambarDalamBlok(el('p', [el('img', [], {})]), FOLDER)).toBeNull()
  })
})

describe('rapatkanGambarBerurutan', () => {
  it('menyatukan gambar yang dipisah baris kosong jadi satu paragraf', () => {
    const hasil = rapatkanGambarBerurutan(
      ['Lihat:', '', '![a](a.png)', '', '![b](b.png)', '', 'Selesai'].join('\n')
    )
    expect(hasil).toBe(['Lihat:', '', '![a](a.png)', '![b](b.png)', '', 'Selesai'].join('\n'))
  })

  it('menyatukan tiga gambar sekaligus', () => {
    const hasil = rapatkanGambarBerurutan('![a](a.png)\n\n![b](b.png)\n\n![c](c.png)')
    expect(hasil).toBe('![a](a.png)\n![b](b.png)\n![c](c.png)')
  })

  it('teks tanpa gambar tidak berubah sama sekali', () => {
    const teks2 = 'Satu\n\nDua\n\nTiga'
    expect(rapatkanGambarBerurutan(teks2)).toBe(teks2)
  })

  it('isi blok kode tidak disentuh', () => {
    const asli = ['```', '![a](a.png)', '', '![b](b.png)', '```'].join('\n')
    expect(rapatkanGambarBerurutan(asli)).toBe(asli)
  })

  it('baris gambar dengan judul dan spasi menjorok ikut dikenali', () => {
    const hasil = rapatkanGambarBerurutan('![a](a.png "satu")\n\n   ![b](b.png "dua")')
    expect(hasil).toBe('![a](a.png "satu")\n   ![b](b.png "dua")')
  })
})

describe('bacaSumberGambar', () => {
  it('data URL gambar dipakai apa adanya', () => {
    const g = bacaSumberGambar(PNG, FOLDER)
    expect(g.jenis).toBe('data')
    expect(g.tampil).toBe(PNG)
    expect(g.alasan).toBeNull()
  })

  it('data URL yang bukan gambar ditolak', () => {
    const g = bacaSumberGambar('data:text/html;base64,PGI+', FOLDER)
    expect(g.tampil).toBeNull()
    expect(g.jenis).toBe('lain')
    expect(g.alasan).not.toBeNull()
  })

  it('gambar dari internet tidak tampil dan alasannya menyebut sebabnya', () => {
    for (const src of ['https://contoh.test/a.png', 'http://contoh.test/a.png', '//cdn/a.png']) {
      const g = bacaSumberGambar(src, FOLDER)
      expect(g.jenis).toBe('jaringan')
      expect(g.tampil).toBeNull()
      expect(g.alasan).toBe(ALASAN_JARINGAN)
    }
  })

  it('path relatif di dalam folder kerja jadi URL file:', () => {
    expect(bacaSumberGambar('gambar.png', FOLDER).tampil).toBe('file:///C:/Proyek/Chat/gambar.png')
    expect(bacaSumberGambar('sub\\gambar.png', FOLDER).tampil).toBe(
      'file:///C:/Proyek/Chat/sub/gambar.png'
    )
    expect(bacaSumberGambar('file:///C:/Proyek/Chat/a.png', FOLDER).tampil).toBe(
      'file:///C:/Proyek/Chat/a.png'
    )
  })

  it('gambar di luar folder kerja ditolak walau ada folder kerjanya', () => {
    for (const src of ['../luar.png', 'C:\\Lain\\a.png', 'file:///C:/Lain/a.png']) {
      const g = bacaSumberGambar(src, FOLDER)
      expect(g.tampil).toBeNull()
      expect(g.alasan).toBe(ALASAN_DI_LUAR_FOLDER)
    }
  })

  it('tanpa folder kerja, gambar lokal tidak bisa dipastikan aman', () => {
    expect(bacaSumberGambar('gambar.png', null).alasan).toBe(ALASAN_TANPA_FOLDER)
    expect(bacaSumberGambar('gambar.png', null).tampil).toBeNull()
  })

  it('skema lain dan teks kosong tidak pernah dimuat', () => {
    expect(bacaSumberGambar('blob:https://a/1', FOLDER).jenis).toBe('lain')
    expect(bacaSumberGambar('javascript:alert(1)', FOLDER).jenis).toBe('lain')
    expect(bacaSumberGambar('   ', FOLDER).tampil).toBeNull()
  })
})

describe('gambarDariNode / gambarDariSumber', () => {
  it('membawa alt dan judul dari markdown', () => {
    const g = gambarDariNode(img(PNG, '  tangkapan layar  ', 'versi besar'), FOLDER)
    expect(g).toEqual({
      sumber: PNG,
      tampil: PNG,
      jenis: 'data',
      alt: 'tangkapan layar',
      judul: 'versi besar',
      alasan: null
    })
  })

  it('tanpa src atau tanpa teks apa pun hasilnya null', () => {
    expect(gambarDariNode(el('img', [], {}), FOLDER)).toBeNull()
    expect(gambarDariSumber('  ', 'a', '', FOLDER)).toBeNull()
  })

  it('judul kosong jadi null, bukan string kosong', () => {
    expect(gambarDariSumber(PNG, '', '   ', FOLDER)?.judul).toBeNull()
  })
})

describe('urlDariJalur / jalurDariUrlFile', () => {
  it('bolak-balik antara path Windows dan URL file:', () => {
    const jalur = 'C:\\Proyek\\Chat\\gambar satu.png'
    const url = urlDariJalur(jalur)
    expect(url).toBe('file:///C:/Proyek/Chat/gambar%20satu.png')
    expect(jalurDariUrlFile(url)).toBe('C:/Proyek/Chat/gambar satu.png')
  })

  it('path posix juga dikenali', () => {
    expect(urlDariJalur('/home/u/a.png')).toBe('file:///home/u/a.png')
    expect(jalurDariUrlFile('file:///home/u/a.png')).toBe('/home/u/a.png')
  })

  it('karakter yang merusak URL di-encode', () => {
    expect(urlDariJalur('C:\\a\\b#1.png')).toBe('file:///C:/a/b%231.png')
    expect(jalurDariUrlFile('file:///C:/a/b%231.png')).toBe('C:/a/b#1.png')
  })
})

describe('batas zoom pratinjau', () => {
  it('zoom selalu di antara pas layar (1) dan 8', () => {
    expect(batasiZoom(0.2)).toBe(1)
    expect(batasiZoom(-5)).toBe(1)
    expect(batasiZoom(99)).toBe(ZOOM_MAKS)
    expect(batasiZoom(Number.NaN)).toBe(1)
    expect(batasiZoom(1.25)).toBe(1.25)
  })

  it('tombol − / ＋ melangkah 1,25× dan berhenti di ujung', () => {
    expect(zoomBerikut(1, 1)).toBe(1.25)
    expect(zoomBerikut(1.25, 1)).toBe(1.56)
    expect(zoomBerikut(1, -1)).toBe(1)
    expect(zoomBerikut(ZOOM_MAKS, 1)).toBe(ZOOM_MAKS)
    expect(zoomBerikut(4, -1)).toBe(3.2)
  })

  it('roda mouse: ke atas memperbesar, delta nol tidak mengubah apa pun', () => {
    expect(zoomDariRoda(2, -100)).toBe(2.5)
    expect(zoomDariRoda(2, 100)).toBe(1.6)
    expect(zoomDariRoda(2, 0)).toBe(2)
    expect(zoomDariRoda(1, 100)).toBe(1)
  })

  it('angka zoom ditampilkan bulat dalam persen', () => {
    expect(persenZoom(1)).toBe('100%')
    expect(persenZoom(1.25)).toBe('125%')
    expect(persenZoom(8)).toBe('800%')
    expect(persenZoom(0)).toBe('100%')
  })
})

describe('label & pindah gambar', () => {
  it('label galeri menyebut jumlah gambar', () => {
    expect(labelGaleri(2)).toBe('Galeri · 2 gambar')
    expect(labelGaleri(5)).toBe('Galeri · 5 gambar')
  })

  it('indeks galeri memutar di kedua ujungnya', () => {
    expect(indeksBerikut(0, 3, 1)).toBe(1)
    expect(indeksBerikut(2, 3, 1)).toBe(0)
    expect(indeksBerikut(0, 3, -1)).toBe(2)
    expect(indeksBerikut(0, 1, 1)).toBe(0)
    expect(indeksBerikut(9, 0, 1)).toBe(0)
  })

  it('keterangan memakai alt, lalu judul, lalu kosong', () => {
    const dasar = { sumber: PNG, tampil: PNG, jenis: 'data' as const, alasan: null }
    expect(keteranganGambar({ ...dasar, alt: '  dua   kata ', judul: 'judul' })).toBe('dua kata')
    expect(keteranganGambar({ ...dasar, alt: '', judul: 'judul' })).toBe('judul')
    expect(keteranganGambar({ ...dasar, alt: '  ', judul: null })).toBe('')
  })
})

describe('namaBerkasGambar', () => {
  const saat = new Date(2026, 10, 6, 14, 32)
  const dasar = {
    sumber: PNG,
    tampil: PNG,
    jenis: 'data' as const,
    alt: '',
    judul: null,
    alasan: null
  }

  it('memakai tanggal-jam dan ekstensi dari jenis gambar', () => {
    expect(namaBerkasGambar(dasar, saat)).toBe('fungu-gambar-20261106-1432.png')
    expect(namaBerkasGambar({ ...dasar, sumber: 'data:image/jpeg;base64,/9j/' }, saat)).toBe(
      'fungu-gambar-20261106-1432.jpg'
    )
  })

  it('nomor urut galeri ditambahkan setelah jam', () => {
    expect(namaBerkasGambar(dasar, saat, 2)).toBe('fungu-gambar-20261106-1432-2.png')
  })

  it('ekstensi diambil dari path, dan berkas tak dikenal jadi png', () => {
    expect(namaBerkasGambar({ ...dasar, sumber: 'C:\\a\\FOTO.JPG' }, saat)).toBe(
      'fungu-gambar-20261106-1432.jpg'
    )
    expect(namaBerkasGambar({ ...dasar, sumber: 'file:///C:/a/lukisan.webp' }, saat)).toBe(
      'fungu-gambar-20261106-1432.webp'
    )
    expect(namaBerkasGambar({ ...dasar, sumber: 'gambar' }, saat)).toBe(
      'fungu-gambar-20261106-1432.png'
    )
  })
})

describe('bersihkanUrlJawaban', () => {
  const bawaan = (u: string): string => (u.startsWith('data:') || u.startsWith('file:') ? '' : u)
  const png = 'data:image/png;base64,iVBORw0KGgo='
  it('meloloskan data:image dan file: hanya untuk src <img>', () => {
    expect(bersihkanUrlJawaban(png, 'src', 'img', bawaan)).toBe(png)
    expect(bersihkanUrlJawaban('file:///C:/a/b.png', 'src', 'img', bawaan)).toBe(
      'file:///C:/a/b.png'
    )
  })
  it('tautan href dan data: non-gambar tetap lewat pembersih bawaan', () => {
    expect(bersihkanUrlJawaban(png, 'href', 'a', bawaan)).toBe('')
    expect(bersihkanUrlJawaban('data:text/html;base64,PHA+', 'src', 'img', bawaan)).toBe('')
    expect(bersihkanUrlJawaban('file:///C:/a.html', 'href', 'a', bawaan)).toBe('')
  })
})

describe('gambarDariJalurDalamBlok', () => {
  const kode = (isi: string): Element => el('code', [teks(isi)])
  const tautan = (href: string): Element => el('a', [teks('lihat')], { href })

  it('mengambil path gambar di kode sebaris dan tautan, di dalam folder kerja', () => {
    const isi = gambarDariJalurDalamBlok(
      el('p', [
        teks('File: '),
        kode(String.raw`C:\Proyek\Chat\hasil\grafik.png`),
        teks(' dan '),
        tautan('./hasil/foto.jpg')
      ]),
      FOLDER
    )
    expect(isi.map((g) => g.alt)).toEqual(['grafik.png', 'foto.jpg'])
    expect(isi[0]?.tampil).toBe('file:///C:/Proyek/Chat/hasil/grafik.png')
  })

  it('melewati path di luar folder, bukan-gambar, nama tanpa folder, dan tanpa folder kerja', () => {
    const p = el('p', [
      kode(String.raw`C:\Lain\x.png`),
      kode('src/main/index.ts'),
      kode('merah.png'),
      tautan('https://example.com/a.png')
    ])
    expect(gambarDariJalurDalamBlok(p, FOLDER)).toEqual([])
    expect(gambarDariJalurDalamBlok(el('p', [kode('hasil/a.png')]), null)).toEqual([])
  })

  it('tidak mengulang path yang sama dan tidak masuk ke <pre>', () => {
    const p = el('p', [kode('hasil/a.png'), kode('HASIL/A.PNG'), el('pre', [kode('hasil/b.png')])])
    expect(gambarDariJalurDalamBlok(p, FOLDER).map((g) => g.sumber)).toEqual(['hasil/a.png'])
  })
})

describe('jalurGambarDiLuarFolder', () => {
  const kode = (isi: string): Element => el('code', [teks(isi)])
  const SCRATCH = String.raw`C:\Temp\scratchpad\a.png`

  it('mengambil path gambar lengkap di luar folder kerja saja', () => {
    const p = el('p', [
      kode(SCRATCH),
      kode(String.raw`C:\Proyek\Chat\hasil\b.png`),
      kode('hasil/c.png'),
      kode(String.raw`C:\Temp\catatan.txt`)
    ])
    expect(jalurGambarDiLuarFolder(p, FOLDER)).toEqual([SCRATCH])
  })

  it('chat tanpa folder kerja: path lengkap tetap kandidat, relatif tidak', () => {
    const p = el('p', [kode(SCRATCH), kode('hasil/c.png')])
    expect(jalurGambarDiLuarFolder(p, null)).toEqual([SCRATCH])
  })
})
