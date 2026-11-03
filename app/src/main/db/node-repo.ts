import type { Node, NodeBaru, NodeUbah, StatusChat } from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan, transaksi } from './koneksi'

const KOLOM = `
  id, parent_id, jenis, nama, ikon, warna, folder_kerja,
  bintang, dilipat, urutan, geser_x, geser_y, dibuat, diarsip
`

export function ambilNode(id: number): Node | undefined {
  return barisSatu<Node>(`SELECT ${KOLOM} FROM node WHERE id = ?`, id)
}

export function daftarAnak(
  parentId: number | null,
  opsi: { termasukArsip?: boolean } = {}
): Node[] {
  const saringArsip = opsi.termasukArsip ? '' : 'AND diarsip IS NULL'
  return barisBanyak<Node>(
    `SELECT ${KOLOM} FROM node WHERE parent_id IS ? ${saringArsip} ORDER BY urutan, id`,
    parentId
  )
}

/** Semua node sekaligus; kanvas membangun pohonnya sendiri. */
export function ambilPohon(opsi: { termasukArsip?: boolean } = {}): Node[] {
  const saringArsip = opsi.termasukArsip ? '' : 'WHERE diarsip IS NULL'
  return barisBanyak<Node>(
    `SELECT ${KOLOM} FROM node ${saringArsip} ORDER BY parent_id, urutan, id`
  )
}

function urutanBerikut(parentId: number | null): number {
  const baris = barisSatu<{ berikut: number }>(
    'SELECT COALESCE(MAX(urutan), -1) + 1 AS berikut FROM node WHERE parent_id IS ?',
    parentId
  )
  return baris?.berikut ?? 0
}

export function buatNode(data: NodeBaru): Node {
  const parentId = data.parent_id ?? null
  return transaksi(() => {
    const { id } = jalankan(
      `INSERT INTO node (parent_id, jenis, nama, ikon, warna, folder_kerja, bintang, dilipat, urutan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parentId,
      data.jenis,
      data.nama,
      data.ikon ?? null,
      data.warna ?? null,
      data.folder_kerja ?? null,
      data.bintang ?? 0,
      data.dilipat ?? 0,
      data.urutan ?? urutanBerikut(parentId)
    )
    return ambilNode(id)!
  })
}

/** Ubah kolom tampilan. `parent_id` dan `jenis` tidak lewat sini — pakai pindahNode. */
export function ubahNode(id: number, ubah: NodeUbah): Node {
  const kolom = Object.keys(ubah) as (keyof NodeUbah)[]
  if (kolom.length === 0) return ambilNode(id)!

  const set = kolom.map((k) => `${k} = ?`).join(', ')
  const nilai = kolom.map((k) => ubah[k] ?? null)
  jalankan(`UPDATE node SET ${set} WHERE id = ?`, ...nilai, id)
  return ambilNode(id)!
}

/** Pindah ke grup lain, taruh paling akhir. Trigger SQLite menolak lingkaran. */
export function pindahNode(id: number, parentId: number | null): Node {
  return transaksi(() => {
    jalankan(
      'UPDATE node SET parent_id = ?, urutan = ? WHERE id = ?',
      parentId,
      urutanBerikut(parentId),
      id
    )
    return ambilNode(id)!
  })
}

/** Sembunyikan tanpa menghapus. `diarsip = false` mengembalikannya ke kanvas. */
export function arsipNode(id: number, diarsip = true): Node {
  jalankan(
    'UPDATE node SET diarsip = ? WHERE id = ?',
    diarsip ? new Date().toISOString() : null,
    id
  )
  return ambilNode(id)!
}

export function hapusNode(id: number): void {
  jalankan('DELETE FROM node WHERE id = ?', id)
}

/** Folder kerja efektif: milik node sendiri atau warisan induk terdekat (view `node_folder`). */
export function folderEfektif(nodeId: number): string | null {
  const baris = barisSatu<{ folder_kerja: string }>(
    'SELECT folder_kerja FROM node_folder WHERE node_id = ?',
    nodeId
  )
  return baris?.folder_kerja ?? null
}

/** Jumlah chat per status di bawah satu grup, sedalam apa pun (view `grup_status`). */
export function statusGrup(grupId: number): Partial<Record<StatusChat, number>> {
  const baris = barisBanyak<{ status: StatusChat; jumlah: number }>(
    'SELECT status, jumlah FROM grup_status WHERE grup_id = ?',
    grupId
  )
  const hasil: Partial<Record<StatusChat, number>> = {}
  for (const b of baris) hasil[b.status] = b.jumlah
  return hasil
}
