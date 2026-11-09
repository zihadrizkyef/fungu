import { describe, expect, it } from 'vitest'
import {
  bacaMasukan,
  ikonAlat,
  jumlahBarisEdit,
  jumlahHasilCari,
  kategoriAlat,
  paramBertahap,
  ringkasKartu
} from '../../src/renderer/chat/kartu-alat'

describe('kategoriAlat & ikonAlat (B17)', () => {
  it('tool dikenal masuk kategorinya, tak dikenal jatuh ke lain', () => {
    expect(kategoriAlat('Bash')).toBe('eksekusi')
    expect(kategoriAlat('Edit')).toBe('jalur')
    expect(kategoriAlat('Grep')).toBe('eksplorasi')
    expect(kategoriAlat('WebSearch')).toBe('web')
    expect(kategoriAlat('Task')).toBe('task')
    expect(kategoriAlat('McpToolAjaib')).toBe('lain')
  })

  it('ikon beda per kategori; tak dikenal tetap punya ikon', () => {
    expect(ikonAlat('Bash')).not.toBe(ikonAlat('Read'))
    expect(ikonAlat('McpToolAjaib')).toBe('🔧')
  })
})

describe('ringkasKartu (B17)', () => {
  it('Bash: perintah pendek satu baris', () => {
    expect(ringkasKartu('Bash', { command: 'npm run typecheck' })).toBe('npm run typecheck')
    expect(ringkasKartu('Bash', { command: 'a\nb\nc' })).toBe('a b c')
  })

  it('Edit: berkas + perkiraan ± baris', () => {
    expect(
      ringkasKartu('Edit', { file_path: 'a/b/c.css', old_string: 'x\ny', new_string: 'z' })
    ).toBe('c.css · +1 −2')
  })

  it('Read: path saja; Grep: pola; WebSearch: kueri; Task: deskripsi', () => {
    expect(ringkasKartu('Read', { file_path: 'a/b/d.ts' })).toBe('d.ts')
    expect(ringkasKartu('Grep', { pattern: 'ringkasAlat' })).toBe('"ringkasAlat"')
    expect(ringkasKartu('WebSearch', { query: 'electron vite' })).toBe('"electron vite"')
    expect(ringkasKartu('WebFetch', { url: 'https://a.dev/x', prompt: 'q' })).toBe(
      'https://a.dev/x'
    )
    expect(ringkasKartu('Task', { description: 'Riset pola' })).toBe('Riset pola')
  })

  it('teks panjang dipotong; tanpa data kembali null (pakai label lama)', () => {
    expect(ringkasKartu('Bash', { command: 'x'.repeat(200) })?.length).toBeLessThan(90)
    expect(ringkasKartu('Bash', {})).toBeNull()
    expect(ringkasKartu('McpTool', { apapun: 1 })).toBeNull()
  })

  it('jumlahBarisEdit: MultiEdit menjumlah semua potongan', () => {
    expect(jumlahBarisEdit({ edits: [{ old_string: 'a\nb', new_string: 'c' }] })).toBe('+1 −2')
    expect(jumlahBarisEdit({})).toBeNull()
  })
})

describe('bacaMasukan & paramBertahap (B19)', () => {
  it('JSON utuh terbaca, setengah jadi kembali null', () => {
    expect(bacaMasukan('{"command":"ls"}')).toEqual({ command: 'ls' })
    expect(bacaMasukan('{"command":')).toBeNull()
    expect(bacaMasukan('')).toBeNull()
  })

  it('paramBertahap: kunci yang sudah lengkap jadi baris', () => {
    expect(paramBertahap('{"command":"npm run build","timeout":60}')).toEqual([
      { kunci: 'command', nilai: 'npm run build' },
      { kunci: 'timeout', nilai: '60' }
    ])
    expect(paramBertahap('{"command":')).toBeNull()
    expect(paramBertahap('{}')).toBeNull()
  })
})

describe('jumlahHasilCari', () => {
  it('membaca "Found N" dari keluaran Grep', () => {
    expect(jumlahHasilCari('Found 3 files')).toBe(3)
  })

  it('Glob polos: jumlah baris tak kosong', () => {
    expect(jumlahHasilCari('a.ts\nb.ts\n')).toBe(2)
    expect(jumlahHasilCari(null)).toBeNull()
    expect(jumlahHasilCari('')).toBeNull()
  })
})
