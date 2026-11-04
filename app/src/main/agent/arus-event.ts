import { EventEmitter } from 'node:events'
import type { EventChat } from '@shared/tipe'

/** Event yang belum tentu tersimpan (delta teks) atau sudah tersimpan di tabel `event`. */
export interface EventLive {
  nodeId: number
  jenis: string
  /** JSON mentah dari provider, apa adanya. */
  isi: string
  parentToolId: string | null
  /** Baris `event` di database; `null` untuk delta yang sengaja tidak disimpan. */
  tersimpan: EventChat | null
}

const pemancar = new EventEmitter()
const KANAL = 'baru'

/**
 * Dengarkan event baru dari semua adapter (untuk disiarkan ke panel chat).
 * Mengembalikan fungsi berhenti.
 */
export function padaEventBaru(fn: (e: EventLive) => void): () => void {
  pemancar.on(KANAL, fn)
  return () => {
    pemancar.off(KANAL, fn)
  }
}

/** Umumkan satu event ke pendengar. Pendengar yang melempar error tidak boleh mengganggu adapter. */
export function umumkanEvent(e: EventLive): void {
  try {
    pemancar.emit(KANAL, e)
  } catch {
    /* diabaikan */
  }
}
