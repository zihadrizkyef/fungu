/** Uji pencatatan dan ringkasan pemakaian (T-051), DB SQLite di memori. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, jalankan, tutupDb } from '../../src/main/db/koneksi'
import * as eventRepo from '../../src/main/db/event-repo'
import * as nodeRepo from '../../src/main/db/node-repo'
import {
  catatPemakaian,
  kuotaTerakhir,
  ringkasPemakaian,
  waktuSqlite
} from '../../src/main/db/pemakaian-repo'
import * as sesiRepo from '../../src/main/db/sesi-repo'

let chatA: number
let chatB: number

beforeEach(() => {
  const db = bukaDb(':memory:')
  db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Claude', 'cli_claude')").run()
  const grup = nodeRepo.buatNode({ jenis: 'grup', nama: 'Grup' }).id
  chatA = nodeRepo.buatNode({ jenis: 'chat', nama: 'A', parent_id: grup }).id
  chatB = nodeRepo.buatNode({ jenis: 'chat', nama: 'B', parent_id: grup }).id
  sesiRepo.buatSesi({ node_id: chatA, provider_id: 1 })
  sesiRepo.buatSesi({ node_id: chatB, provider_id: 1 })
})

afterEach(() => tutupDb())

/** Pindahkan waktu semua baris pemakaian satu chat, supaya bisa menguji "hari ini" dan "7 hari". */
function ubahWaktu(nodeId: number, waktu: Date): void {
  jalankan('UPDATE pemakaian SET waktu = ? WHERE node_id = ?', waktuSqlite(waktu), nodeId)
}

describe('catatPemakaian', () => {
  it('menyimpan baris dan menambah sesi.biaya_usd bila ada biaya', () => {
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 0.25, token: 1000 })
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 0.1, token: 500 })
    expect(sesiRepo.ambilSesi(chatA)?.biaya_usd).toBeCloseTo(0.35, 8)
    expect(ringkasPemakaian().perNode[chatA]).toMatchObject({ token: 1500 })
  })

  it('provider tanpa harga hanya mencatat token dan tidak menyentuh biaya sesi', () => {
    catatPemakaian(chatA, { sumber: 'openai_compat', biaya: 0, token: 800 })
    expect(sesiRepo.ambilSesi(chatA)?.biaya_usd).toBe(0)
    expect(ringkasPemakaian().perNode[chatA]).toMatchObject({ biaya: 0, token: 800 })
  })

  it('tidak mencatat giliran kosong', () => {
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 0, token: 0 })
    expect(ringkasPemakaian().perNode[chatA]).toBeUndefined()
  })
})

describe('ringkasPemakaian', () => {
  it('menghitung per chat: total, hari ini, dan giliran terakhir', () => {
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 0.2, token: 100 })
    ubahWaktu(chatA, new Date(Date.now() - 3 * 24 * 3600 * 1000))
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 0.06, token: 50 })
    const p = ringkasPemakaian().perNode[chatA]
    expect(p.biaya).toBeCloseTo(0.26, 8)
    expect(p.token).toBe(150)
    expect(p.biayaHariIni).toBeCloseTo(0.06, 8)
    expect(p.biayaTerakhir).toBeCloseTo(0.06, 8)
  })

  it('memisahkan biaya Claude dan token provider custom, hari ini vs 7 hari', () => {
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 1, token: 10 })
    catatPemakaian(chatB, { sumber: 'openai_compat', biaya: 0, token: 92_000 })
    // Pemakaian Claude 3 hari lalu: masuk 7 hari, tidak masuk hari ini.
    catatPemakaian(chatB, { sumber: 'cli_claude', biaya: 5, token: 10 })
    jalankan(
      "UPDATE pemakaian SET waktu = ? WHERE sumber = 'cli_claude' AND biaya_usd = 5",
      waktuSqlite(new Date(Date.now() - 3 * 24 * 3600 * 1000))
    )
    const r = ringkasPemakaian()
    expect(r.hariIni.biayaClaude).toBeCloseTo(1, 8)
    expect(r.hariIni.tokenCustom).toBe(92_000)
    expect(r.tujuhHari.biayaClaude).toBeCloseTo(6, 8)
  })

  it('pemakaian lebih tua dari 7 hari tidak dihitung di jendela 7 hari', () => {
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 2, token: 10 })
    ubahWaktu(chatA, new Date(Date.now() - 9 * 24 * 3600 * 1000))
    expect(ringkasPemakaian().tujuhHari.biayaClaude).toBe(0)
  })

  it('"hari ini" dimulai tengah malam waktu lokal sesuai `sekarang`', () => {
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 3, token: 10 })
    ubahWaktu(chatA, new Date(2026, 10, 5, 9, 0, 0))
    expect(ringkasPemakaian(new Date(2026, 10, 5, 23, 0, 0)).hariIni.biayaClaude).toBe(3)
    expect(ringkasPemakaian(new Date(2026, 10, 6, 0, 30, 0)).hariIni.biayaClaude).toBe(0)
  })

  it('hapus chat ikut menghapus pemakaiannya', () => {
    catatPemakaian(chatA, { sumber: 'cli_claude', biaya: 1, token: 10 })
    nodeRepo.hapusNode(chatA)
    expect(ringkasPemakaian().perNode[chatA]).toBeUndefined()
  })
})

describe('kuotaTerakhir', () => {
  const event = (persenLima: number): string =>
    JSON.stringify({
      type: 'rate_limit_event',
      rate_limit_info: {
        status: 'allowed',
        unifiedWindows: {
          five_hour: { utilization: persenLima / 100, resetsAt: 1793859600 },
          seven_day: { utilization: 0.4, resetsAt: 1793894400 }
        }
      }
    })

  it('null bila belum ada event kuota', () => {
    expect(kuotaTerakhir()).toBeNull()
  })

  it('mengambil event kuota terbaru dari chat mana pun', () => {
    eventRepo.tambahEvent({ node_id: chatA, jenis: 'kuota', isi: event(10) })
    eventRepo.tambahEvent({ node_id: chatB, jenis: 'kuota', isi: event(55) })
    expect(kuotaTerakhir()?.limaJam?.persen).toBe(55)
  })

  it('melewati event kuota lama yang tidak punya angka jendela', () => {
    eventRepo.tambahEvent({ node_id: chatA, jenis: 'kuota', isi: event(30) })
    eventRepo.tambahEvent({
      node_id: chatA,
      jenis: 'kuota',
      isi: JSON.stringify({ rate_limit_info: { status: 'allowed' } })
    })
    eventRepo.tambahEvent({ node_id: chatA, jenis: 'kuota', isi: 'bukan json' })
    expect(kuotaTerakhir()?.limaJam?.persen).toBe(30)
  })
})
