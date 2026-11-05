/** Uji pengenalan tautan berkas dan batas folder kerja (T-082). Murni, tanpa disk. */
import { describe, expect, it } from 'vitest'
import {
  bacaTautanBerkas,
  diDalamFolder,
  diDalamFolderChat,
  gabungJalur,
  keNomorBaris
} from '../../src/shared/berkas'

describe('bacaTautanBerkas', () => {
  it('mengenali path relatif dan nomor barisnya', () => {
    expect(bacaTautanBerkas('src/main/index.ts:12')).toEqual({
      path: 'src/main/index.ts',
      baris: 12
    })
    expect(bacaTautanBerkas('app/package.json')).toEqual({ path: 'app/package.json', baris: null })
    expect(bacaTautanBerkas('docs/KEPUTUSAN.md:12:5')).toEqual({
      path: 'docs/KEPUTUSAN.md',
      baris: 12
    })
    expect(bacaTautanBerkas('src/a.ts#L42')).toEqual({ path: 'src/a.ts', baris: 42 })
    expect(bacaTautanBerkas('src/a.ts#L42C7')).toEqual({ path: 'src/a.ts', baris: 42 })
  })

  it('mengenali path absolut Windows dan posix', () => {
    expect(bacaTautanBerkas('C:\\proyek\\app\\a.ts')).toEqual({
      path: 'C:\\proyek\\app\\a.ts',
      baris: null
    })
    expect(bacaTautanBerkas('C:/proyek/app/a.ts:3')).toEqual({
      path: 'C:/proyek/app/a.ts',
      baris: 3
    })
    expect(bacaTautanBerkas('/home/user/a.ts')).toEqual({ path: '/home/user/a.ts', baris: null })
  })

  it('membuka encoding dan membuang kurung autolink', () => {
    expect(bacaTautanBerkas('src/folder%20saya/a.ts')).toEqual({
      path: 'src/folder saya/a.ts',
      baris: null
    })
    expect(bacaTautanBerkas('<C:\\a\\b.ts>')).toEqual({ path: 'C:\\a\\b.ts', baris: null })
  })

  it('menolak URL, jangkar, nama berkas tanpa folder, dan teks aneh', () => {
    for (const bukan of [
      'https://example.com/a/b',
      'http://localhost:5173/',
      'mailto:halo@contoh.id',
      'fungu://chat/3',
      '#bagian-atas',
      'README.md',
      'src/main/',
      'src/main/a.ts?x=1',
      '',
      '   ',
      'a b'
    ]) {
      expect(bacaTautanBerkas(bukan), bukan).toBeNull()
    }
    expect(bacaTautanBerkas(null)).toBeNull()
    expect(bacaTautanBerkas(42)).toBeNull()
  })

  it('mode ketat (kode sebaris) minta nama berkas yang jelas', () => {
    expect(bacaTautanBerkas('src/main/index.ts', { ketat: true })).toEqual({
      path: 'src/main/index.ts',
      baris: null
    })
    expect(bacaTautanBerkas('src/a/b:12', { ketat: true })).toEqual({ path: 'src/a/b', baris: 12 })
    expect(bacaTautanBerkas('dan/atau', { ketat: true })).toBeNull()
    expect(bacaTautanBerkas('src/main', { ketat: true })).toBeNull()
  })
})

describe('keNomorBaris', () => {
  it('hanya menerima bilangan bulat 1…1.000.000', () => {
    expect(keNomorBaris('12')).toBe(12)
    expect(keNomorBaris(7)).toBe(7)
    expect(keNomorBaris('0')).toBeNull()
    expect(keNomorBaris('1.5')).toBeNull()
    expect(keNomorBaris('99999999')).toBeNull()
    expect(keNomorBaris(null)).toBeNull()
  })
})

describe('diDalamFolder', () => {
  it('menerima path di dalam folder, tanpa peduli huruf besar/kecil di Windows', () => {
    expect(diDalamFolder('C:\\proyek', 'C:\\Proyek\\src\\a.ts')).toBe(true)
    expect(diDalamFolder('C:\\proyek\\', 'C:\\proyek\\a.ts')).toBe(true)
    expect(diDalamFolder('C:/proyek', 'C:\\proyek\\a.ts')).toBe(true)
  })

  it('menolak folder tetangga yang namanya berawalan sama', () => {
    expect(diDalamFolder('/home/x/proyek', '/home/x/proyek-lain/a.ts')).toBe(false)
    expect(diDalamFolder('C:\\proyek', 'C:\\proyek-lain\\a.ts')).toBe(false)
    expect(diDalamFolder('C:\\proyek', 'D:\\proyek\\a.ts')).toBe(false)
    // Folder itu sendiri dianggap "di dalam" (folder kerja bukan berkas, jadi nanti ditolak
    // oleh pemeriksaan berkas di main).
    expect(diDalamFolder('C:\\proyek', 'C:\\proyek')).toBe(true)
  })

  it('peka huruf untuk path posix', () => {
    expect(diDalamFolder('/home/x/Proyek', '/home/x/proyek/a.ts')).toBe(false)
  })
})

describe('gabungJalur', () => {
  it('menyelesaikan path relatif terhadap folder kerja', () => {
    expect(gabungJalur('C:\\proyek', 'src/a.ts')).toBe('C:\\proyek\\src\\a.ts')
    expect(gabungJalur('/home/x/proyek', 'src/a.ts')).toBe('/home/x/proyek/src/a.ts')
    expect(gabungJalur('C:\\proyek', 'src/./a.ts')).toBe('C:\\proyek\\src\\a.ts')
    expect(gabungJalur('C:\\proyek', 'src/../a.ts')).toBe('C:\\proyek\\a.ts')
  })

  it('membiarkan path absolut apa adanya', () => {
    expect(gabungJalur('C:\\proyek', 'C:\\lain\\a.ts')).toBe('C:\\lain\\a.ts')
    expect(gabungJalur('/home/x', '/etc/passwd')).toBe('/etc/passwd')
  })

  it('tidak pernah menelan akar saat `..` berlebihan', () => {
    expect(gabungJalur('/home/x', '../../etc/passwd')).toBe('/etc/passwd')
    expect(gabungJalur('C:\\proyek', '../../..\\a.ts')).toBe('C:\\a.ts')
  })
})

describe('diDalamFolderChat', () => {
  it('path relatif diperiksa setelah diselesaikan', () => {
    expect(diDalamFolderChat('C:\\proyek', 'src/a.ts')).toBe(true)
    expect(diDalamFolderChat('C:\\proyek', '../lain/a.ts')).toBe(false)
    expect(diDalamFolderChat('C:\\proyek', 'C:\\lain\\a.ts')).toBe(false)
  })
})
