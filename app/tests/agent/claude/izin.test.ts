/** Uji jembatan izin Claude (T-099): protokol control_request/control_response dari CLI asli diteruskan ke kartu izin. */
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  AdapterClaude,
  susunArgumen,
  type FungsiSpawn,
  type ProsesAnak
} from '../../../src/main/agent/claude/adapter'
import {
  PESAN_TOLAK,
  bacaPesanKontrol,
  barisGantiMode,
  barisJawabIzin,
  modeCliAwal,
  pertanyaanDariMasukan,
  pilihanDariSaran,
  detailIzinClaude,
  ringkasIzinClaude
} from '../../../src/main/agent/claude/izin-claude'
import { jawabIzin, permintaanMenunggu } from '../../../src/main/agent/izin'
import { daftarEvent } from '../../../src/main/db/event-repo'
import { bukaDb, tutupDb } from '../../../src/main/db/koneksi'
import * as nodeRepo from '../../../src/main/db/node-repo'
import * as sesiRepo from '../../../src/main/db/sesi-repo'

/** Bentuk asli dari `claude` 2.1.306 (--permission-prompt-tool stdio), Write ke tes.txt. */
const PERMINTAAN_WRITE = {
  type: 'control_request',
  request_id: 'req-1',
  request: {
    subtype: 'can_use_tool',
    tool_name: 'Write',
    display_name: 'Write',
    input: { file_path: 'C:\\proyek\\tes.txt', content: 'halo' },
    description: 'tes.txt',
    permission_suggestions: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }],
    tool_use_id: 'toolu_1'
  }
}

describe('bacaPesanKontrol', () => {
  it('mengenali permintaan izin alat', () => {
    expect(bacaPesanKontrol(PERMINTAAN_WRITE)).toEqual({
      jenis: 'izin',
      permintaan: {
        requestId: 'req-1',
        alat: 'Write',
        masukan: { file_path: 'C:\\proyek\\tes.txt', content: 'halo' },
        deskripsi: 'tes.txt',
        saran: {
          permisi: { type: 'setMode', mode: 'acceptEdits', destination: 'session' },
          label: 'terima semua edit di chat ini',
          keterangan: expect.any(String),
          modeSesi: 'terima_edit'
        }
      }
    })
  })

  it('jawaban CLI atas permintaan kontrol Fungu dikenali (bukan event lain)', () => {
    expect(
      bacaPesanKontrol({ type: 'control_response', response: { subtype: 'success' } })
    ).toEqual({ jenis: 'respons' })
  })

  it('control_request selain can_use_tool ditandai tak didukung (tetap harus dijawab)', () => {
    expect(
      bacaPesanKontrol({
        type: 'control_request',
        request_id: 'r2',
        request: { subtype: 'hook_callback' }
      })
    ).toEqual({ jenis: 'tak_didukung', requestId: 'r2', subtype: 'hook_callback' })
  })

  it('control_cancel_request dikenali; event biasa bukan pesan kontrol', () => {
    expect(bacaPesanKontrol({ type: 'control_cancel_request', request_id: 'r3' })).toEqual({
      jenis: 'batal',
      requestId: 'r3'
    })
    expect(bacaPesanKontrol({ type: 'assistant', message: {} })).toBeNull()
    expect(bacaPesanKontrol({ type: 'control_request' })).toBeNull() // tanpa request_id
  })
})

describe('ringkas dan detail izin', () => {
  it('ringkasan per alat', () => {
    expect(ringkasIzinClaude('Write', { file_path: 'a.ts' })).toBe('Menulis a.ts')
    expect(ringkasIzinClaude('Edit', { file_path: 'a.ts' })).toBe('Mengubah a.ts')
    expect(ringkasIzinClaude('Bash', { command: 'npm test\nlagi' })).toBe('Menjalankan: npm test')
    expect(ringkasIzinClaude('Bash', { command: 'x'.repeat(300) }).length).toBeLessThan(140)
    expect(ringkasIzinClaude('WebSearch', {})).toBe('Memakai alat WebSearch')
    // Mode rencana (T-138, C13): ExitPlanMode punya ringkasan khusus.
    expect(ringkasIzinClaude('ExitPlanMode', { plan: '...' })).toBe('Rencana siap dieksekusi')
  })

  it('detail: perintah, isi berkas, perbedaan Edit, atau JSON masukan', () => {
    expect(detailIzinClaude('Bash', { command: 'ls' })).toBe('ls')
    expect(detailIzinClaude('Write', { content: 'isi' })).toBe('isi')
    expect(detailIzinClaude('Edit', { old_string: 'a\nb', new_string: 'c' })).toBe('- a\n- b\n+ c')
    // Rencana (T-138, C13): isi plan apa adanya, bukan JSON.
    expect(detailIzinClaude('ExitPlanMode', { plan: '## Rencana\n- langkah 1' })).toBe(
      '## Rencana\n- langkah 1'
    )
    expect(detailIzinClaude('Lain', { x: 1 })).toContain('"x": 1')
    expect(detailIzinClaude('Lain', {})).toBeNull()
  })
})

describe('barisJawabIzin', () => {
  it('izinkan: behavior allow + updatedInput, diakhiri baris baru', () => {
    const baris = barisJawabIzin('req-1', true, { file_path: 'a' })
    expect(baris.endsWith('\n')).toBe(true)
    expect(JSON.parse(baris)).toEqual({
      type: 'control_response',
      response: {
        subtype: 'success',
        request_id: 'req-1',
        response: { behavior: 'allow', updatedInput: { file_path: 'a' } }
      }
    })
  })

  it('tolak: behavior deny + pesan untuk agent', () => {
    const j = JSON.parse(barisJawabIzin('req-1', false, {}))
    expect(j.response.response).toEqual({ behavior: 'deny', message: PESAN_TOLAK })
  })
})

describe('saran izin dan mode', () => {
  it('acceptEdits dikenali; tujuan selain session dipaksa session', () => {
    expect(
      pilihanDariSaran([{ type: 'setMode', mode: 'acceptEdits', destination: 'userSettings' }])
    ).toMatchObject({ permisi: { destination: 'session' }, modeSesi: 'terima_edit' })
  })

  it('aturan (addRules) jadi "jangan tanya lagi untuk ..." dan tidak mengganti mode', () => {
    const s = pilihanDariSaran([
      {
        type: 'addRules',
        rules: [{ toolName: 'Bash', ruleContent: 'git status:*' }],
        behavior: 'allow',
        destination: 'localSettings'
      }
    ])
    expect(s).toMatchObject({
      label: 'jangan tanya lagi untuk Bash(git status:*)',
      modeSesi: null,
      permisi: { destination: 'session' }
    })
  })

  it('saran tak dikenal atau bukan larik diabaikan', () => {
    expect(pilihanDariSaran(undefined)).toBeNull()
    expect(pilihanDariSaran([{ type: 'setMode', mode: 'bypassPermissions' }])).toBeNull()
    expect(pilihanDariSaran([{ type: 'addRules', rules: [] }])).toBeNull()
  })

  it('jawaban allow membawa updatedPermissions hanya bila ada', () => {
    const permisi = { type: 'setMode', mode: 'acceptEdits', destination: 'session' }
    const dengan = JSON.parse(barisJawabIzin('r', true, {}, permisi)).response.response
    expect(dengan).toEqual({ behavior: 'allow', updatedInput: {}, updatedPermissions: [permisi] })
    const tanpa = JSON.parse(barisJawabIzin('r', true, {})).response.response
    expect(tanpa).not.toHaveProperty('updatedPermissions')
    // Menolak tidak pernah membawa izin tambahan.
    expect(JSON.parse(barisJawabIzin('r', false, {}, permisi)).response.response).toEqual({
      behavior: 'deny',
      message: PESAN_TOLAK
    })
  })

  it('mode: pesan ganti mode dan mode awal proses', () => {
    expect(JSON.parse(barisGantiMode('m1', 'rencana'))).toEqual({
      type: 'control_request',
      request_id: 'm1',
      request: { subtype: 'set_permission_mode', mode: 'plan' }
    })
    expect(modeCliAwal('terima_edit')).toBe('acceptEdits')
    expect(modeCliAwal('rencana')).toBe('plan')
    expect(modeCliAwal('auto')).toBe('auto')
    expect(modeCliAwal('bypass')).toBe('bypassPermissions')
    expect(modeCliAwal('tanya_dulu')).toBeUndefined()
    expect(modeCliAwal('aneh')).toBeUndefined()
  })
})

class ProsesPalsu extends EventEmitter {
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  ditulis = ''
  constructor() {
    super()
    this.stdin.on('data', (d: Buffer) => (this.ditulis += d.toString()))
  }
  tutup(kode: number | null = 0): void {
    this.stdout.end()
    setImmediate(() => this.emit('close', kode, null))
  }
}

let node: number
let palsu: ProsesPalsu
const spawnPalsu: FungsiSpawn = () => palsu as unknown as ProsesAnak
const giliran = (): Promise<void> => new Promise((r) => setImmediate(r))
const kirimCli = async (obj: object): Promise<void> => {
  palsu.stdout.write(`${JSON.stringify(obj)}\n`)
  await giliran()
}
const jenisEvent = (): string[] => daftarEvent(node).map((e) => e.jenis)
/** Pesan control_response yang sampai ke stdin CLI. */
const jawabanKeCli = (): { request_id: string; response: Record<string, unknown> }[] =>
  palsu.ditulis
    .split('\n')
    .filter(Boolean)
    .map((b) => JSON.parse(b))
    .filter((j) => j.type === 'control_response')
    .map((j) => j.response)

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  node = nodeRepo.buatNode({ jenis: 'chat', nama: 'c' }).id
  sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
  palsu = new ProsesPalsu()
})

afterEach(() => tutupDb())

describe('susunArgumen', () => {
  it('meminta CLI menanyakan izin lewat stdio, bukan menolak otomatis', () => {
    const a = susunArgumen()
    const i = a.indexOf('--permission-prompt-tool')
    expect(i).toBeGreaterThan(-1)
    expect(a[i + 1]).toBe('stdio')
  })
})

describe('AdapterClaude: izin alat', () => {
  it('control_request jadi event izin + status butuh_kamu, bukan event lain', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    await kirimCli(PERMINTAAN_WRITE)

    expect(jenisEvent()).toEqual(['izin'])
    const isi = JSON.parse(daftarEvent(node)[0]!.isi)
    expect(isi).toMatchObject({
      id: 'req-1',
      alat: 'Write',
      ringkas: 'Menulis C:\\proyek\\tes.txt'
    })
    expect(sesiRepo.ambilSesi(node)?.status).toBe('butuh_kamu')
    expect(permintaanMenunggu(node).map((p) => p.id)).toEqual(['req-1'])
    expect(jawabanKeCli()).toEqual([]) // belum dijawab user

    palsu.tutup()
    await a.tamat
  })

  it('user mengizinkan: control_response allow dengan input yang sama dikirim ke CLI, status kembali jalan', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    await kirimCli(PERMINTAAN_WRITE)
    expect(jawabIzin('req-1', true)).toBe(true)
    await giliran()

    expect(jawabanKeCli()).toEqual([
      {
        subtype: 'success',
        request_id: 'req-1',
        response: {
          behavior: 'allow',
          updatedInput: { file_path: 'C:\\proyek\\tes.txt', content: 'halo' }
        }
      }
    ])
    expect(sesiRepo.ambilSesi(node)?.status).toBe('jalan')
    expect(jenisEvent()).toEqual(['izin', 'izin_jawab'])

    palsu.tutup()
    await a.tamat
  })

  it('kartu membawa pilihan; "Boleh, dan jangan tanya lagi" mengirim saran CLI dan mengubah mode chat', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    await kirimCli(PERMINTAAN_WRITE)
    const kartu = JSON.parse(daftarEvent(node)[0]!.isi)
    expect(kartu.pilihan).toMatchObject({ label: 'terima semua edit di chat ini' })

    expect(jawabIzin('req-1', true, true)).toBe(true)
    await giliran()
    expect(jawabanKeCli()[0]!.response).toMatchObject({
      behavior: 'allow',
      updatedPermissions: [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }]
    })
    expect(JSON.parse(daftarEvent(node)[1]!.isi)).toMatchObject({ boleh: true, terus: true })
    expect(sesiRepo.ambilSesi(node)?.mode_izin).toBe('terima_edit')

    palsu.tutup()
    await a.tamat
  })

  it('"jangan tanya lagi" ditolak kalau kartu tak menawarkan; menolak tak membawa saran', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    const tanpaSaran = structuredClone(PERMINTAAN_WRITE)
    delete (tanpaSaran.request as Record<string, unknown>).permission_suggestions
    await kirimCli(tanpaSaran)
    expect(jawabIzin('req-1', true, true)).toBe(true)
    await giliran()
    expect(jawabanKeCli()[0]!.response).not.toHaveProperty('updatedPermissions')
    expect(sesiRepo.ambilSesi(node)?.mode_izin).toBe('tanya_dulu')

    await kirimCli({ ...PERMINTAAN_WRITE, request_id: 'req-2' })
    expect(jawabIzin('req-2', false, true)).toBe(true)
    await giliran()
    expect(jawabanKeCli()[1]!.response).toEqual({ behavior: 'deny', message: PESAN_TOLAK })
    expect(sesiRepo.ambilSesi(node)?.mode_izin).toBe('tanya_dulu')

    palsu.tutup()
    await a.tamat
  })

  it('aturModeIzin menulis control_request ganti mode ke CLI', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    a.aturModeIzin('terima_edit')
    await giliran()
    const baris = palsu.ditulis
      .split('\n')
      .filter(Boolean)
      .map((b) => JSON.parse(b))
    expect(baris[0]).toMatchObject({
      type: 'control_request',
      request: { subtype: 'set_permission_mode', mode: 'acceptEdits' }
    })
    palsu.tutup()
    await a.tamat
  })

  it('user menolak: control_response deny dengan pesan untuk agent', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    await kirimCli(PERMINTAAN_WRITE)
    jawabIzin('req-1', false)
    await giliran()

    expect(jawabanKeCli()[0]!.response).toEqual({ behavior: 'deny', message: PESAN_TOLAK })

    palsu.tutup()
    await a.tamat
  })

  it('CLI membatalkan sendiri (control_cancel_request): kartu ditutup sebagai batal, tak ada jawaban ke CLI', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    await kirimCli(PERMINTAAN_WRITE)
    await kirimCli({ type: 'control_cancel_request', request_id: 'req-1' })

    expect(permintaanMenunggu(node)).toEqual([])
    const jawab = JSON.parse(daftarEvent(node).at(-1)!.isi)
    expect(jawab).toMatchObject({ id: 'req-1', boleh: false, batal: true })
    expect(jawabanKeCli()).toEqual([]) // CLI sudah tidak menunggu

    palsu.tutup()
    await a.tamat
  })

  it('proses keluar saat izin menunggu: permintaan dibatalkan, tak menulis ke stdin yang sudah mati', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    await kirimCli(PERMINTAAN_WRITE)
    palsu.tutup(0)
    await a.tamat
    await giliran()

    expect(permintaanMenunggu(node)).toEqual([])
    expect(jawabanKeCli()).toEqual([])
    expect(jenisEvent()).toContain('izin_jawab')
  })

  it('control_request yang tak didukung dijawab galat supaya CLI tidak menggantung', async () => {
    const a = new AdapterClaude({ nodeId: node, spawnFn: spawnPalsu })
    await kirimCli({
      type: 'control_request',
      request_id: 'req-9',
      request: { subtype: 'hook_callback' }
    })

    const j = palsu.ditulis
      .split('\n')
      .filter(Boolean)
      .map((b) => JSON.parse(b))
      .find((x) => x.type === 'control_response')
    expect(j.response).toMatchObject({ subtype: 'error', request_id: 'req-9' })
    expect(jenisEvent()).toEqual(['error'])

    palsu.tutup()
    await a.tamat
  })
})

describe('pertanyaan AskUserQuestion', () => {
  const masukan = {
    questions: [
      {
        question: 'Lanjut?',
        header: 'Mockup',
        multiSelect: false,
        options: [{ label: 'Cocok', description: 'Lanjut kode' }, { label: 'Revisi' }]
      }
    ]
  }

  it('dibaca jadi pertanyaan berpilihan dan tanpa detail JSON', () => {
    expect(pertanyaanDariMasukan('AskUserQuestion', masukan)).toEqual([
      {
        pertanyaan: 'Lanjut?',
        judul: 'Mockup',
        banyak: false,
        pilihan: [
          { label: 'Cocok', keterangan: 'Lanjut kode' },
          { label: 'Revisi', keterangan: '' }
        ]
      }
    ])
    expect(detailIzinClaude('AskUserQuestion', masukan)).toBeNull()
    expect(ringkasIzinClaude('AskUserQuestion', masukan)).toBe('Agent bertanya')
  })

  it('alat lain atau bentuk rusak = null', () => {
    expect(pertanyaanDariMasukan('Bash', masukan)).toBeNull()
    expect(pertanyaanDariMasukan('AskUserQuestion', { questions: [{ question: 'x' }] })).toBeNull()
  })
})
