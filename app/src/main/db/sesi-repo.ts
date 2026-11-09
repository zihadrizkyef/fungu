import type { Sesi, SesiBaru, SesiUbah, StatusChat } from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan } from './koneksi'

const KOLOM = `
  node_id, provider_id, model, effort, status, mode_izin,
  engine_session_id, worktree, ringkasan, biaya_usd, aktif_terakhir
`

export function ambilSesi(nodeId: number): Sesi | undefined {
  return barisSatu<Sesi>(`SELECT ${KOLOM} FROM sesi WHERE node_id = ?`, nodeId)
}

/** Semua sesi, yang terakhir aktif di atas. */
export function daftarSesi(): Sesi[] {
  return barisBanyak<Sesi>(`SELECT ${KOLOM} FROM sesi ORDER BY aktif_terakhir DESC NULLS LAST`)
}

/** Trigger SQLite menolak kalau `node_id` bukan node chat. */
export function buatSesi(data: SesiBaru): Sesi {
  jalankan(
    `INSERT INTO sesi (node_id, provider_id, model, effort, status, mode_izin, engine_session_id, worktree, ringkasan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    data.node_id,
    data.provider_id,
    data.model ?? null,
    data.effort ?? null,
    data.status ?? 'nunggu',
    data.mode_izin ?? 'tanya_dulu',
    data.engine_session_id ?? null,
    data.worktree ?? null,
    data.ringkasan ?? null
  )
  return ambilSesi(data.node_id)!
}

export function ubahSesi(nodeId: number, ubah: SesiUbah): Sesi {
  const kolom = Object.keys(ubah) as (keyof SesiUbah)[]
  if (kolom.length === 0) return ambilSesi(nodeId)!

  // Ganti status = penanda waktu baru. Untuk `beres`, inilah "sejak kapan beres" (arsip otomatis, K-16).
  if (ubah.status !== undefined && ubah.aktif_terakhir === undefined) {
    ubah = { ...ubah, aktif_terakhir: new Date().toISOString() }
  }
  const kolomAkhir = Object.keys(ubah) as (keyof SesiUbah)[]
  const set = kolomAkhir.map((k) => `${k} = ?`).join(', ')
  const nilai = kolomAkhir.map((k) => ubah[k] ?? null)
  jalankan(`UPDATE sesi SET ${set} WHERE node_id = ?`, ...nilai, nodeId)
  return ambilSesi(nodeId)!
}

/** Ubah status chat sekaligus mencatat kapan terakhir aktif. */
export function ubahStatus(nodeId: number, status: StatusChat): Sesi {
  return ubahSesi(nodeId, { status, aktif_terakhir: new Date().toISOString() })
}

/**
 * Jumlah chat per status yang belum diarsip (T-126): dipakai tray dan konfirmasi keluar.
 * Chat yang diarsip tidak dihitung karena sudah tidak terlihat di kanvas.
 */
export function hitungStatusChat(): Partial<Record<StatusChat, number>> {
  const baris = barisBanyak<{ status: StatusChat; jumlah: number }>(
    `SELECT s.status AS status, COUNT(*) AS jumlah
       FROM sesi s JOIN node n ON n.id = s.node_id
      WHERE n.diarsip IS NULL
      GROUP BY s.status`
  )
  const hasil: Partial<Record<StatusChat, number>> = {}
  for (const b of baris) hasil[b.status] = b.jumlah
  return hasil
}

/** Tambah biaya giliran ini ke total chat. */
export function tambahBiaya(nodeId: number, usd: number): Sesi {
  jalankan(
    'UPDATE sesi SET biaya_usd = biaya_usd + ?, aktif_terakhir = ? WHERE node_id = ?',
    usd,
    new Date().toISOString(),
    nodeId
  )
  return ambilSesi(nodeId)!
}
