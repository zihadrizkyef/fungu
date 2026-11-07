import { randomUUID } from 'node:crypto'
import { tambahEvent } from '../../db/event-repo'
import { umumkanEvent } from '../arus-event'
import { terapkanStatus } from '../perubahan-status'

/** Satu permintaan izin yang belum dijawab user. */
export interface PermintaanIzin {
  id: string
  nodeId: number
  /** Nama alat/a system yang meminta, mis. `tulis_file` atau `jalankan_perintah`. */
  alat: string
  /** Satu baris yang dibaca user, mis. "Menulis src/index.ts". */
  ringkas: string
  /** Isi lengkap (mis. perintah shell atau potongan isi berkas), boleh null. */
  detail: string | null
}

interface Tunggu {
  permintaan: PermintaanIzin
  selesai: (boleh: boolean) => void
}

/** Permintaan yang belum dijawab, per id. */
const menunggu = new Map<string, Tunggu>()

/** Maksimum karakter detail yang disimpan. */
const BATAS_DETAIL = 4000

function simpan(nodeId: number, jenis: string, isi: Record<string, unknown>): void {
  const teks = JSON.stringify(isi)
  const tersimpan = tambahEvent({
    node_id: nodeId,
    jenis,
    isi: teks,
    parent_tool_id: null
  })
  umumkanEvent({ nodeId, jenis, isi: teks, parentToolId: null, tersimpan })
}

/**
 * Minta izin user sebelum menjalankan sesuatu. `Promise` selesai dengan `true` (boleh) atau
 * `false` (jangan dulu / dibatalkan). Status chat jadi `butuh_kamu` selama menunggu (K-19).
 */
export function mintaIzin(
  nodeId: number,
  minta: { id?: string; alat: string; ringkas: string; detail?: string | null }
): Promise<boolean> {
  // `id` boleh diisi pemanggil (mis. request_id dari CLI Claude) supaya jawaban dan pembatalan bisa dicocokkan.
  const id = minta.id ?? randomUUID()
  const detail =
    minta.detail == null || minta.detail === '' ? null : minta.detail.slice(0, BATAS_DETAIL)
  const permintaan: PermintaanIzin = {
    id,
    nodeId,
    alat: minta.alat,
    ringkas: minta.ringkas,
    detail
  }

  return new Promise<boolean>((selesai) => {
    menunggu.set(id, { permintaan, selesai })
    simpan(nodeId, 'izin', {
      id,
      alat: permintaan.alat,
      ringkas: permintaan.ringkas,
      detail: permintaan.detail
    })
    terapkanStatus(nodeId, { tipe: 'izin_diminta' })
  })
}

/** Permintaan yang masih menunggu jawaban (untuk mengingatkan user setelah panel ditutup). */
export function permintaanMenunggu(nodeId?: number): PermintaanIzin[] {
  return [...menunggu.values()]
    .map((t) => t.permintaan)
    .filter((p) => nodeId === undefined || p.nodeId === nodeId)
}

/**
 * Jawab satu permintaan izin. `false` dikembalikan bila id itu tidak (lagi) menunggu,
 * mis. sudah dijawab atau agent sudah dihentikan.
 */
export function jawabIzin(id: string, boleh: boolean): boolean {
  const tunggu = menunggu.get(id)
  if (!tunggu) return false
  menunggu.delete(id)
  simpan(tunggu.permintaan.nodeId, 'izin_jawab', { id, boleh })
  terapkanStatus(tunggu.permintaan.nodeId, { tipe: 'izin_dijawab' })
  tunggu.selesai(boleh)
  return true
}

/** Batalkan satu permintaan (mis. CLI membatalkannya sendiri). Dianggap "jangan"; `false` bila tak menunggu. */
export function batalkanIzinPermintaan(id: string): boolean {
  const tunggu = menunggu.get(id)
  if (!tunggu) return false
  menunggu.delete(id)
  simpan(tunggu.permintaan.nodeId, 'izin_jawab', { id, boleh: false, batal: true })
  terapkanStatus(tunggu.permintaan.nodeId, { tipe: 'izin_dijawab' })
  tunggu.selesai(false)
  return true
}

/** Batalkan semua permintaan milik satu chat (agent dihentikan / proses keluar). Dianggap "jangan". */
export function batalkanIzin(nodeId: number): void {
  for (const [id, tunggu] of [...menunggu]) {
    if (tunggu.permintaan.nodeId !== nodeId) continue
    menunggu.delete(id)
    simpan(nodeId, 'izin_jawab', { id, boleh: false, batal: true })
    tunggu.selesai(false)
  }
}
