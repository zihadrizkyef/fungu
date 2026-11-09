import { describe, expect, it } from 'vitest'
import {
  domainDari,
  kueriFetch,
  uraiHalaman,
  uraiHasilCarian
} from '../../src/renderer/chat/hasil-web'

const KELUARAN_CARIAN = `Found 3 results:
1. Electron-Vite: Build better Electron apps
   URL: https://electron-vite.org/
   Snippet: Electron-Vite is a build tool for Electron.
2. React 19 Upgrade Guide
   URL: https://react.dev/blog/react-19
   Snippet: React 19 adds support for actions.`

describe('uraiHasilCarian (B18 WebSearch)', () => {
  it('mengurai daftar bernomor jadi judul + sumber + kutipan', () => {
    expect(uraiHasilCarian(KELUARAN_CARIAN)).toEqual([
      {
        judul: 'Electron-Vite: Build better Electron apps',
        sumber: 'https://electron-vite.org/',
        kutipan: 'Electron-Vite is a build tool for Electron.'
      },
      {
        judul: 'React 19 Upgrade Guide',
        sumber: 'https://react.dev/blog/react-19',
        kutipan: 'React 19 adds support for actions.'
      }
    ])
  })

  it('bentuk tak dikenal → null (kartu memakai isi mentah)', () => {
    expect(uraiHasilCarian('')).toBeNull()
    expect(uraiHasilCarian('sembarang teks tanpa nomor')).toBeNull()
    expect(uraiHasilCarian('Found 0 results:')).toBeNull()
  })
})

describe('uraiHalaman (B18 WebFetch)', () => {
  it('judul pertama + 2 paragraf jadi satu kutipan', () => {
    const halaman = `# Panduan Tool

Paragraf pertama tentang tool.

| tabel | diabaikan |

Paragraf kedua lanjutan isi.

Paragraf ketiga tidak diikutkan.`
    expect(uraiHalaman(halaman)).toEqual({
      judul: 'Panduan Tool',
      sumber: '',
      kutipan: 'Paragraf pertama tentang tool.\nParagraf kedua lanjutan isi.'
    })
  })

  it('isi terlalu pendek atau kosong → null', () => {
    expect(uraiHalaman('')).toBeNull()
    expect(uraiHalaman('https://satu-tautan-polos.com')).toBeNull()
  })
})

describe('kueriFetch & domainDari', () => {
  it('pertanyaan WebFetch diambil dari prompt', () => {
    expect(kueriFetch({ prompt: 'format input?' })).toBe('format input?')
    expect(kueriFetch({})).toBeNull()
  })

  it('domain pendek dari URL; bukan URL apa adanya', () => {
    expect(domainDari('https://www.react.dev/blog')).toBe('react.dev')
    expect(domainDari('bukan url')).toBe('bukan url')
  })
})
