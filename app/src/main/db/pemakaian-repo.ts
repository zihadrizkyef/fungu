import type { JenisProvider, KuotaClaude, PemakaianNode, RingkasPemakaian } from '@shared/tipe'
import { kuotaDariEvent } from '../agent/pemakaian'
import { barisBanyak, barisSatu, jalankan } from './koneksi'
import { tambahBiaya } from './sesi-repo'

/** Waktu dalam format kolom `waktu` SQLite (UTC, `YYYY-MM-DD HH:MM:SS`). */
export const waktuSqlite = (d: Date): string => d.toISOString().slice(0, 19).replace('T', ' ')

/**
 * Catat pemakaian satu giliran. Biaya ikut menambah `sesi.biaya_usd`. Giliran tanpa biaya dan
 * tanpa token tidak dicatat.
 */
export function catatPemakaian(
  nodeId: number,
  data: { sumber: JenisProvider; biaya: number; token: number }
): void {
  if (data.biaya <= 0 && data.token <= 0) return
  jalankan(
    'INSERT INTO pemakaian (node_id, sumber, biaya_usd, token) VALUES (?, ?, ?, ?)',
    nodeId,
    data.sumber,
    Math.max(0, data.biaya),
    Math.max(0, Math.round(data.token))
  )
  if (data.biaya > 0) tambahBiaya(nodeId, data.biaya)
}

/** Kuota dari event `kuota` terakhir di seluruh chat; null bila belum pernah ada. */
export function kuotaTerakhir(): KuotaClaude | null {
  const baris = barisBanyak<{ isi: string; waktu: string }>(
    "SELECT isi, waktu FROM event WHERE jenis = 'kuota' ORDER BY id DESC LIMIT 5"
  )
  for (const b of baris) {
    try {
      const diterima = `${b.waktu.replace(' ', 'T')}Z`
      const hasil = kuotaDariEvent(JSON.parse(b.isi) as Record<string, unknown>, diterima)
      if (hasil) return hasil
    } catch {
      // Isi rusak: coba event kuota sebelumnya.
    }
  }
  return null
}

/**
 * Semua angka pemakaian. "Hari ini" = sejak tengah malam waktu lokal; "7 hari" = 7×24 jam terakhir.
 * `sekarang` bisa diganti di test.
 */
export function ringkasPemakaian(sekarang: Date = new Date()): RingkasPemakaian {
  const awalHari = waktuSqlite(
    new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate())
  )
  const awalTujuh = waktuSqlite(new Date(sekarang.getTime() - 7 * 24 * 3600 * 1000))

  const perNode: Record<number, PemakaianNode> = {}
  const baris = barisBanyak<{ node_id: number; biaya: number; token: number; hari_ini: number }>(
    `SELECT node_id, SUM(biaya_usd) AS biaya, SUM(token) AS token,
            SUM(CASE WHEN waktu >= ? THEN biaya_usd ELSE 0 END) AS hari_ini
       FROM pemakaian GROUP BY node_id`,
    awalHari
  )
  for (const b of baris) {
    perNode[b.node_id] = {
      biaya: b.biaya,
      token: b.token,
      biayaHariIni: b.hari_ini,
      biayaTerakhir: 0
    }
  }
  const terakhir = barisBanyak<{ node_id: number; biaya_usd: number }>(
    'SELECT node_id, biaya_usd FROM pemakaian WHERE id IN (SELECT MAX(id) FROM pemakaian GROUP BY node_id)'
  )
  for (const t of terakhir) {
    const p = perNode[t.node_id]
    if (p) p.biayaTerakhir = t.biaya_usd
  }

  const jumlah = (kolom: 'biaya_usd' | 'token', sumber: JenisProvider, sejak: string): number =>
    barisSatu<{ n: number | null }>(
      `SELECT SUM(${kolom}) AS n FROM pemakaian WHERE sumber = ? AND waktu >= ?`,
      sumber,
      sejak
    )?.n ?? 0

  return {
    perNode,
    hariIni: {
      biayaClaude: jumlah('biaya_usd', 'cli_claude', awalHari),
      // Provider custom tidak punya harga per model, jadi yang dicatat hanya tokennya.
      tokenCustom:
        jumlah('token', 'openai_compat', awalHari) + jumlah('token', 'cli_claude_custom', awalHari)
    },
    tujuhHari: { biayaClaude: jumlah('biaya_usd', 'cli_claude', awalTujuh) },
    kuota: kuotaTerakhir()
  }
}
