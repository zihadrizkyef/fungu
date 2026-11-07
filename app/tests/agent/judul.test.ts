/** Judul chat otomatis (T-094): pembersih balasan, panggilan CLI palsu, dan pemasangnya. */
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Node } from '@shared/tipe'
import { umumkanEvent } from '../../src/main/agent/arus-event'
import {
  ARGUMEN_JUDUL,
  JUDUL_MAKS,
  bersihkanJudul,
  buatJudulClaude,
  namaMasihBawaan,
  susunPromptJudul
} from '../../src/main/agent/claude/judul'
import { pasangJudulOtomatis, teksHasil, teksPesanUser } from '../../src/main/agent/judul-otomatis'
import type { ProsesAnak } from '../../src/main/agent/claude/adapter'
import { tambahEvent } from '../../src/main/db/event-repo'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as nodeRepo from '../../src/main/db/node-repo'
import { daftarProvider, pastikanProviderBawaan } from '../../src/main/db/provider-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

describe('bersihkanJudul', () => {
  it('membuang kutip, awalan "Judul:", markdown, dan titik akhir', () => {
    expect(bersihkanJudul('"Skrip bilangan prima Python."')).toBe('Skrip bilangan prima Python')
    expect(bersihkanJudul('Judul: **Rapikan kanvas**')).toBe('Rapikan kanvas')
    expect(bersihkanJudul('# Tes judul')).toBe('Tes judul')
  })

  it('hanya mengambil baris pertama yang berisi', () => {
    expect(bersihkanJudul('\n\nJudul satu\nPenjelasan panjang')).toBe('Judul satu')
  })

  it('kosong jadi null dan yang kepanjangan dipotong', () => {
    expect(bersihkanJudul('  \n ')).toBeNull()
    expect(bersihkanJudul('""')).toBeNull()
    const panjang = bersihkanJudul('a'.repeat(200))!
    expect(panjang.length).toBeLessThanOrEqual(JUDUL_MAKS)
    expect(panjang.endsWith('…')).toBe(true)
  })
})

describe('namaMasihBawaan & susunPromptJudul', () => {
  it('hanya nama bawaan yang boleh diganti otomatis', () => {
    expect(namaMasihBawaan('Chat baru')).toBe(true)
    expect(namaMasihBawaan(' Node baru ')).toBe(true)
    expect(namaMasihBawaan('Kerjaan kantor')).toBe(false)
  })

  it('memotong masukan panjang dan menyertakan jawaban bila ada', () => {
    const p = susunPromptJudul('x'.repeat(5000), 'jawab')
    expect(p.length).toBeLessThan(1500)
    expect(p).toContain('Jawaban asisten')
    expect(susunPromptJudul('halo', null)).not.toContain('Jawaban asisten')
  })

  it('CLI dijalankan tanpa alat dan tanpa menyimpan sesi', () => {
    expect(ARGUMEN_JUDUL).toContain('--no-session-persistence')
    expect(ARGUMEN_JUDUL.slice(ARGUMEN_JUDUL.indexOf('--tools'))).toEqual(['--tools', ''])
  })
})

/** Proses palsu: menulis `keluaran` ke stdout lalu keluar dengan `kode`. */
function prosesPalsu(keluaran: string, kode = 0): { proses: ProsesAnak; masukan: () => string } {
  const stdin = new PassThrough()
  const stdout = new PassThrough()
  const stderr = new PassThrough()
  let diterima = ''
  stdin.on('data', (d: Buffer) => (diterima += d.toString()))
  const pendengar: Record<string, (...a: never[]) => void> = {}
  stdin.on('finish', () => {
    stdout.write(keluaran)
    setTimeout(() => (pendengar.close as (k: number) => void)(kode), 0)
  })
  const proses = {
    stdin,
    stdout,
    stderr,
    on: (k: string, fn: (...a: never[]) => void) => {
      pendengar[k] = fn
      return proses
    }
  } as unknown as ProsesAnak
  return { proses, masukan: () => diterima }
}

describe('buatJudulClaude', () => {
  it('mengirim prompt lewat stdin dan mengembalikan judul bersih', async () => {
    const { proses, masukan } = prosesPalsu('"Hitung bilangan prima"\n')
    const judul = await buatJudulClaude('bikin skrip prima', 'ini skripnya', {
      bukaFn: () => proses
    })
    expect(judul).toBe('Hitung bilangan prima')
    expect(masukan()).toContain('bikin skrip prima')
  })

  it('kode keluar bukan 0 → null', async () => {
    const { proses } = prosesPalsu('Failed to authenticate', 1)
    expect(await buatJudulClaude('a', null, { bukaFn: () => proses })).toBeNull()
  })

  it('gagal membuka proses → null, tanpa melempar', async () => {
    const judul = await buatJudulClaude('a', null, {
      bukaFn: () => {
        throw new Error('ENOENT')
      }
    })
    expect(judul).toBeNull()
  })
})

describe('pembaca event', () => {
  it('teksPesanUser membaca bentuk Claude dan bentuk cadangan', () => {
    expect(
      teksPesanUser(JSON.stringify({ type: 'user', message: { role: 'user', content: 'halo' } }))
    ).toBe('halo')
    expect(teksPesanUser(JSON.stringify({ type: 'user', text: 'hai' }))).toBe('hai')
    expect(teksPesanUser('bukan json')).toBeNull()
  })

  it('teksHasil: sukses → teks, galat → null', () => {
    expect(teksHasil(JSON.stringify({ type: 'result', result: 'selesai' }))).toBe('selesai')
    expect(teksHasil(JSON.stringify({ type: 'result', is_error: true, result: 'x' }))).toBeNull()
  })
})

describe('pasangJudulOtomatis', () => {
  let berhenti: () => void
  let diubah: Node[]
  let chat: number

  const mulai = (judul: string | null, nama = 'Chat baru'): void => {
    chat = nodeRepo.buatNode({ jenis: 'chat', nama }).id
    const claude = daftarProvider().find((p) => p.jenis === 'cli_claude')!
    sesiRepo.buatSesi({ node_id: chat, provider_id: claude.id, model: null, effort: null })
    tambahEvent({
      node_id: chat,
      jenis: 'pesan_user',
      isi: JSON.stringify({ type: 'user', message: { role: 'user', content: 'bikin skrip prima' } })
    })
    berhenti = pasangJudulOtomatis({
      padaBerubah: (n) => diubah.push(n),
      buat: () => Promise.resolve(judul)
    })
  }
  const hasil = (): void =>
    umumkanEvent({
      nodeId: chat,
      jenis: 'hasil',
      isi: JSON.stringify({ type: 'result', result: 'ok' }),
      parentToolId: null,
      tersimpan: null
    })
  const kerja = (jenis = 'teks'): void =>
    umumkanEvent({ nodeId: chat, jenis, isi: '{}', parentToolId: null, tersimpan: null })
  const tunggu = (): Promise<void> => new Promise((r) => setTimeout(r, 20))

  beforeEach(() => {
    bukaDb(':memory:')
    pastikanProviderBawaan()
    diubah = []
  })
  afterEach(() => {
    berhenti?.()
    tutupDb()
  })

  it('mengganti nama bawaan dengan judul dan memberi kabar', async () => {
    mulai('Skrip bilangan prima')
    hasil()
    await tunggu()
    expect(nodeRepo.ambilNode(chat)!.nama).toBe('Skrip bilangan prima')
    expect(diubah).toHaveLength(1)
  })

  it('nama yang diketik user tidak diganti', async () => {
    mulai('Judul AI', 'Kerjaan kantor')
    hasil()
    await tunggu()
    expect(nodeRepo.ambilNode(chat)!.nama).toBe('Kerjaan kantor')
    expect(diubah).toHaveLength(0)
  })

  it('gagal membuat judul → nama tetap', async () => {
    mulai(null)
    hasil()
    await tunggu()
    expect(nodeRepo.ambilNode(chat)!.nama).toBe('Chat baru')
  })

  it('judul dibuat begitu agent mulai bekerja, tanpa menunggu hasil', async () => {
    mulai('Skrip bilangan prima')
    kerja('thinking')
    await tunggu()
    expect(nodeRepo.ambilNode(chat)!.nama).toBe('Skrip bilangan prima')
    expect(diubah).toHaveLength(1)
  })

  it('event kerja berikutnya dalam satu giliran tidak memanggil CLI lagi', async () => {
    let panggilan = 0
    mulai(null)
    berhenti()
    berhenti = pasangJudulOtomatis({
      padaBerubah: (n) => diubah.push(n),
      buat: () => {
        panggilan++
        return Promise.resolve(null)
      }
    })
    kerja('thinking')
    await tunggu()
    kerja('tool_use')
    kerja('teks')
    hasil()
    await tunggu()
    expect(panggilan).toBe(1)
    kerja('thinking') // giliran berikutnya: dicoba lagi
    await tunggu()
    expect(panggilan).toBe(2)
  })
})
