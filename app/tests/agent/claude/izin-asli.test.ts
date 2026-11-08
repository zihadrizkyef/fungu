/**
 * Uji asap dengan binary `claude` ASLI (T-099): izin Write benar-benar lewat kartu izin Fungu.
 * Memakai langganan Claude milik user (K-03), Haiku, folder sementara, sekitar satu sen per jalan.
 * Dilewati kecuali diminta:  FUNGU_UJI_CLI_ASLI=1 npx vitest run tests/agent/claude/izin-asli.test.ts
 */
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AdapterClaude } from '../../../src/main/agent/claude/adapter'
import { jawabIzin, permintaanMenunggu } from '../../../src/main/agent/izin'
import { daftarEvent } from '../../../src/main/db/event-repo'
import { bukaDb, tutupDb } from '../../../src/main/db/koneksi'
import * as nodeRepo from '../../../src/main/db/node-repo'
import * as sesiRepo from '../../../src/main/db/sesi-repo'

const jalan = process.env.FUNGU_UJI_CLI_ASLI === '1'

describe.skipIf(!jalan)('AdapterClaude dengan CLI asli: izin Write', () => {
  let node: number
  let folder: string

  beforeEach(() => {
    const db = bukaDb(':memory:')
    db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
    node = nodeRepo.buatNode({ jenis: 'chat', nama: 'uji izin' }).id
    sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
    folder = realpathSync(mkdtempSync(join(tmpdir(), 'fungu-izin-asli-')))
  })
  afterEach(() => {
    tutupDb()
    rmSync(folder, { recursive: true, force: true })
  })

  /** Jalankan satu giliran dan jawab kartu izin pertama dengan `boleh`. */
  async function jalankan(boleh: boolean): Promise<string[]> {
    const adapter = new AdapterClaude({ nodeId: node, folderKerja: folder, model: 'haiku' })
    adapter.kirimPesan(
      'Buat file tes.txt berisi kata halo memakai tool Write. Jangan lakukan hal lain.'
    )

    const batas = Date.now() + 90_000
    while (permintaanMenunggu(node).length === 0 && Date.now() < batas) {
      await new Promise((r) => setTimeout(r, 200))
    }
    const menunggu = permintaanMenunggu(node)
    expect(menunggu).toHaveLength(1)
    expect(menunggu[0]!.alat).toBe('Write')
    expect(sesiRepo.ambilSesi(node)?.status).toBe('butuh_kamu')
    expect(jawabIzin(menunggu[0]!.id, boleh)).toBe(true)

    // Giliran selesai bila event `hasil` muncul; setelah itu tutup stdin supaya proses keluar.
    while (!daftarEvent(node).some((e) => e.jenis === 'hasil') && Date.now() < batas) {
      await new Promise((r) => setTimeout(r, 200))
    }
    adapter.tutupInput()
    await adapter.tamat
    return daftarEvent(node).map((e) => e.jenis)
  }

  it('diizinkan: berkas benar-benar tertulis dan tidak ada event lain/galat', async () => {
    const jenis = await jalankan(true)
    expect(jenis).toContain('izin')
    expect(jenis).toContain('izin_jawab')
    expect(jenis).not.toContain('lain')
    expect(jenis).not.toContain('error')
    expect(existsSync(join(folder, 'tes.txt'))).toBe(true)
    expect(readFileSync(join(folder, 'tes.txt'), 'utf8').trim()).toBe('halo')
  }, 120_000)

  it('ditolak: berkas tidak dibuat', async () => {
    const jenis = await jalankan(false)
    expect(jenis).toContain('izin_jawab')
    expect(existsSync(join(folder, 'tes.txt'))).toBe(false)
  }, 120_000)
  it('dua Write paralel: hanya satu kartu pada satu waktu dan tidak ada berkas sebelum dijawab (T-101)', async () => {
    const adapter = new AdapterClaude({ nodeId: node, folderKerja: folder, model: 'haiku' })
    adapter.kirimPesan(
      'Buat DUA file sekaligus dalam satu pesan (dua panggilan Write paralel): a.txt berisi A dan b.txt berisi B. Jangan lakukan hal lain.'
    )
    const batas = Date.now() + 90_000
    while (permintaanMenunggu(node).length === 0 && Date.now() < batas) {
      await new Promise((r) => setTimeout(r, 200))
    }
    // Beri waktu: kalau CLI mau menjalankan yang kedua tanpa bertanya, di sini kelihatan.
    await new Promise((r) => setTimeout(r, 8_000))
    expect(permintaanMenunggu(node)).toHaveLength(1)
    expect(existsSync(join(folder, 'a.txt'))).toBe(false)
    expect(existsSync(join(folder, 'b.txt'))).toBe(false)
    await adapter.hentikan()
  }, 120_000)
  it('"Boleh, dan terima semua edit": Write + Edit berikutnya tidak bertanya lagi (T-102)', async () => {
    const adapter = new AdapterClaude({ nodeId: node, folderKerja: folder, model: 'haiku' })
    adapter.kirimPesan('Buat a.txt berisi A dengan Write. Jangan lakukan hal lain.')
    const batas = Date.now() + 90_000
    const tunggu = async (kondisi: () => boolean): Promise<void> => {
      while (!kondisi() && Date.now() < batas) await new Promise((r) => setTimeout(r, 200))
    }
    await tunggu(() => permintaanMenunggu(node).length > 0)
    const kartu = permintaanMenunggu(node)[0]!
    expect(kartu.pilihan?.label).toBe('terima semua edit di chat ini')
    expect(jawabIzin(kartu.id, true, true)).toBe(true)
    await tunggu(() => daftarEvent(node).filter((e) => e.jenis === 'hasil').length >= 1)

    adapter.kirimPesan('Buat c.txt berisi C dengan Write, lalu ubah a.txt jadi AA dengan Edit.')
    await tunggu(() => daftarEvent(node).filter((e) => e.jenis === 'hasil').length >= 2)
    expect(daftarEvent(node).filter((e) => e.jenis === 'izin')).toHaveLength(1)
    expect(readFileSync(join(folder, 'c.txt'), 'utf8').trim()).toBe('C')
    expect(readFileSync(join(folder, 'a.txt'), 'utf8').trim()).toBe('AA')
    expect(sesiRepo.ambilSesi(node)?.mode_izin).toBe('terima_edit')
    adapter.tutupInput()
    await adapter.tamat
  }, 150_000)

  it('mode diganti saat proses hidup (aturModeIzin): Write langsung jalan tanpa kartu (T-102)', async () => {
    const adapter = new AdapterClaude({ nodeId: node, folderKerja: folder, model: 'haiku' })
    adapter.aturModeIzin('terima_edit')
    adapter.kirimPesan('Buat d.txt berisi D dengan Write. Jangan lakukan hal lain.')
    const batas = Date.now() + 90_000
    while (!daftarEvent(node).some((e) => e.jenis === 'hasil') && Date.now() < batas) {
      await new Promise((r) => setTimeout(r, 200))
    }
    expect(daftarEvent(node).some((e) => e.jenis === 'izin')).toBe(false)
    expect(daftarEvent(node).some((e) => e.jenis === 'lain')).toBe(false)
    expect(existsSync(join(folder, 'd.txt'))).toBe(true)
    adapter.tutupInput()
    await adapter.tamat
  }, 120_000)
})

describe.skipIf(!jalan)('AdapterClaude dengan CLI asli: AskUserQuestion', () => {
  let node: number
  let folder: string

  beforeEach(() => {
    const db = bukaDb(':memory:')
    db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
    node = nodeRepo.buatNode({ jenis: 'chat', nama: 'uji tanya' }).id
    sesiRepo.buatSesi({ node_id: node, provider_id: 1 })
    folder = realpathSync(mkdtempSync(join(tmpdir(), 'fungu-tanya-asli-')))
  })
  afterEach(() => {
    tutupDb()
    rmSync(folder, { recursive: true, force: true })
  })

  it('jawaban kartu pertanyaan sampai ke agent lewat updatedInput.answers', async () => {
    const adapter = new AdapterClaude({ nodeId: node, folderKerja: folder, model: 'haiku' })
    adapter.kirimPesan(
      'Pakai tool AskUserQuestion untuk bertanya satu hal: "Warna favorit?" dengan opsi Merah dan Biru. Setelah dijawab, balas satu kalimat berisi warna pilihan user. Jangan lakukan hal lain.'
    )
    const batas = Date.now() + 90_000
    while (permintaanMenunggu(node).length === 0 && Date.now() < batas) {
      await new Promise((r) => setTimeout(r, 200))
    }
    const menunggu = permintaanMenunggu(node)
    expect(menunggu).toHaveLength(1)
    expect(menunggu[0]!.alat).toBe('AskUserQuestion')
    const tanya = menunggu[0]!.pertanyaan
    expect(tanya).not.toBeNull()
    const teksTanya = tanya![0]!.pertanyaan
    expect(jawabIzin(menunggu[0]!.id, true, false, { [teksTanya]: 'Biru' })).toBe(true)

    while (!daftarEvent(node).some((e) => e.jenis === 'hasil') && Date.now() < batas) {
      await new Promise((r) => setTimeout(r, 200))
    }
    adapter.tutupInput()
    await adapter.tamat
    const hasil = daftarEvent(node).find((e) => e.jenis === 'hasil')
    expect(hasil?.isi).toMatch(/Biru/i)
    expect(hasil?.isi).not.toMatch(/Merah/)
  }, 120_000)
})
