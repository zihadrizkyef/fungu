import { EventEmitter } from 'node:events'
import type { StatusChat } from '@shared/tipe'
import { ambilSesi, ubahStatus } from '../db/sesi-repo'
import { petakanStatus, type KejadianAgent } from './status'

export interface PerubahanStatus {
  nodeId: number
  dari: StatusChat
  ke: StatusChat
}

const pemancar = new EventEmitter()
const KANAL = 'berubah'

/** Dengarkan setiap perubahan status chat (untuk notifikasi T-050, kanvas). Mengembalikan fungsi berhenti. */
export function padaStatusBerubah(fn: (p: PerubahanStatus) => void): () => void {
  pemancar.on(KANAL, fn)
  return () => {
    pemancar.off(KANAL, fn)
  }
}

/**
 * Petakan `kejadian` ke status chat `nodeId`, simpan lewat `ubahStatus`
 * (agar `aktif_terakhir` terisi) dan umumkan kalau berubah. Mengembalikan status baru atau `null`.
 */
export function terapkanStatus(nodeId: number, kejadian: KejadianAgent): StatusChat | null {
  const sesi = ambilSesi(nodeId)
  if (!sesi) return null
  const ke = petakanStatus(sesi.status, kejadian)
  if (ke === null) return null
  ubahStatus(nodeId, ke)
  // Pendengar yang melempar error tidak boleh mengganggu adapter.
  try {
    pemancar.emit(KANAL, { nodeId, dari: sesi.status, ke } satisfies PerubahanStatus)
  } catch {
    /* diabaikan */
  }
  return ke
}
