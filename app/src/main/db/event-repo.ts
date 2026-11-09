import type { EventChat } from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan } from './koneksi'

const KOLOM = 'id, node_id, jenis, isi, parent_tool_id, waktu'

export interface EventBaru {
  node_id: number
  jenis: string
  /** JSON mentah dari provider, disimpan apa adanya. */
  isi: string
  parent_tool_id?: string | null
}

export function tambahEvent(data: EventBaru): EventChat {
  const { id } = jalankan(
    'INSERT INTO event (node_id, jenis, isi, parent_tool_id) VALUES (?, ?, ?, ?)',
    data.node_id,
    data.jenis,
    data.isi,
    data.parent_tool_id ?? null
  )
  return barisSatu<EventChat>(`SELECT ${KOLOM} FROM event WHERE id = ?`, id)!
}

/** Riwayat satu chat, terlama dulu. `setelah` = id terakhir yang sudah dipegang UI. */
export function daftarEvent(
  nodeId: number,
  opsi: { setelah?: number; batas?: number } = {}
): EventChat[] {
  return barisBanyak<EventChat>(
    `SELECT ${KOLOM} FROM event WHERE node_id = ? AND id > ? ORDER BY id LIMIT ?`,
    nodeId,
    opsi.setelah ?? 0,
    opsi.batas ?? 500
  )
}

/**
 * Sekumpulan event **sebelum** id tertentu, terlama dulu. Untuk muat bertahap (B09, T-133):
 * panel memuat N event terakhir dulu, lalu memanggil ini dengan `sebelum` = id termua
 * yang sudah dipegang untuk mengambil batch sebelumnya.
 */
export function daftarEventSebelum(nodeId: number, sebelum: number, batas = 50): EventChat[] {
  const baris = barisBanyak<EventChat>(
    `SELECT ${KOLOM} FROM event WHERE node_id = ? AND id < ? ORDER BY id DESC LIMIT ?`,
    nodeId,
    sebelum,
    batas
  )
  return baris.reverse()
}

/** Riwayat terbaru satu chat, dibalik ke urutan lama → baru. Untuk menyusun ulang percakapan. */
export function daftarEventTerakhir(nodeId: number, batas = 500): EventChat[] {
  const baris = barisBanyak<EventChat>(
    `SELECT ${KOLOM} FROM event WHERE node_id = ? ORDER BY id DESC LIMIT ?`,
    nodeId,
    batas
  )
  return baris.reverse()
}

export function hapusEventNode(nodeId: number): void {
  jalankan('DELETE FROM event WHERE node_id = ?', nodeId)
}
