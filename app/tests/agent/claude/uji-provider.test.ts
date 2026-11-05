/** Uji tombol "Tes" provider custom lewat Claude CLI (T-076). Murni: tanpa proses dan tanpa jaringan. */
import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import {
  BERKAS_UJI,
  TOKEN_UJI,
  bacaHasilUji,
  promptUji,
  susunArgumenUji,
  ujiProvider,
  type KeluaranUji
} from '../../../src/main/agent/claude/uji-provider'

/** Jawaban CLI berbentuk `--output-format json`. */
const jawabanJson = (isi: string, isError = false): string =>
  JSON.stringify({ type: 'result', result: isi, is_error: isError, num_turns: 2 })

const hasil = (ubah: Partial<KeluaranUji> = {}): KeluaranUji => ({
  kode: 0,
  keluaran: jawabanJson(`Isinya: ${TOKEN_UJI}`),
  galat: '',
  ...ubah
})

describe('susunArgumenUji', () => {
  it('memaksa alat Read dan keluaran JSON supaya hasilnya mudah dibaca', () => {
    expect(susunArgumenUji('m')).toEqual([
      '-p',
      promptUji(),
      '--model',
      'm',
      '--allowedTools',
      'Read',
      '--output-format',
      'json'
    ])
    expect(promptUji()).toContain(BERKAS_UJI)
  })
})

describe('bacaHasilUji', () => {
  it('token muncul di jawaban = alat diteruskan', () => {
    const h = bacaHasilUji(hasil())
    expect(h.status).toBe('siap')
    expect(h.jawaban).toContain(TOKEN_UJI)
  })

  it('menjawab tanpa token = gateway membuang tools', () => {
    const h = bacaHasilUji(
      hasil({ keluaran: jawabanJson('Maaf, saya tidak bisa membuka berkas apa pun.') })
    )
    expect(h.status).toBe('alat_dibuang')
    expect(h.pesan).toMatch(/membuang tools/i)
  })

  it('keluar dengan kode gagal: laporkan stderr, bukan "tools dibuang"', () => {
    const h = bacaHasilUji(hasil({ kode: 1, keluaran: '', galat: 'Invalid API key' }))
    expect(h.status).toBe('gagal')
    expect(h.pesan).toContain('Invalid API key')
  })

  it('CLI melaporkan is_error: gagal', () => {
    const h = bacaHasilUji(hasil({ keluaran: jawabanJson('model tidak ditemukan', true) }))
    expect(h.status).toBe('gagal')
    expect(h.pesan).toContain('model tidak ditemukan')
  })

  it('keluaran yang bukan JSON: gagal, bukan dianggap alat dibuang', () => {
    const h = bacaHasilUji(hasil({ keluaran: 'command not found' }))
    expect(h.status).toBe('gagal')
    expect(h.pesan).toMatch(/tidak dikenali/i)
  })

  it('token tetap menang walau kode keluar bukan nol', () => {
    expect(bacaHasilUji(hasil({ kode: 3 })).status).toBe('siap')
  })
})

describe('ujiProvider', () => {
  it('menulis berkas token, memakai env provider, dan membersihkan folder', async () => {
    let argsDilihat: string[] = []
    let envDilihat: NodeJS.ProcessEnv = {}
    let isiBerkas = ''

    const h = await ujiProvider({
      baseUrl: 'https://g.test/anthropic/',
      kunci: 'k-9',
      model: 'MiniMax-M3',
      konteks: 200_000,
      jalankanFn: async (_perintah, args, opsi) => {
        argsDilihat = args
        envDilihat = opsi.env
        isiBerkas = await readFile(`${opsi.cwd}/${BERKAS_UJI}`, 'utf8')
        return { kode: 0, keluaran: jawabanJson(`Isinya: ${TOKEN_UJI}`), galat: '' }
      }
    })

    expect(h.status).toBe('siap')
    expect(isiBerkas).toContain(TOKEN_UJI)
    expect(argsDilihat).toEqual(susunArgumenUji('MiniMax-M3'))
    expect(envDilihat).toMatchObject({
      ANTHROPIC_BASE_URL: 'https://g.test/anthropic',
      ANTHROPIC_AUTH_TOKEN: 'k-9',
      ANTHROPIC_MODEL: 'MiniMax-M3',
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000'
    })
  })

  it('galat spawn dilaporkan sebagai gagal, bukan melempar', async () => {
    const h = await ujiProvider({
      baseUrl: 'https://g.test',
      kunci: 'k',
      model: 'm',
      jalankanFn: async () => ({ kode: null, keluaran: '', galat: 'spawn claude ENOENT' })
    })
    expect(h.status).toBe('gagal')
    expect(h.pesan).toContain('ENOENT')
  })
})
