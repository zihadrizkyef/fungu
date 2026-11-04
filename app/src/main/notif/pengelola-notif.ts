import type { PerubahanStatus } from '../agent/perubahan-status'
import { putuskanNotifikasi, susunNotifikasi, type StatusNotifikasi } from './keputusan'

/** Penampil notifikasi. Di aplikasi: Electron `Notification`; di test: tiruan. */
export interface PenampilNotifikasi {
  tampilkan(isi: { judul: string; isi: string }, padaKlik: () => void): void
}

export interface DependensiNotifikasi {
  /** Berlangganan perubahan status; mengembalikan fungsi berhenti (`padaStatusBerubah`). */
  berlangganan: (fn: (p: PerubahanStatus) => void) => () => void
  /** Nama chat, atau `null` kalau node tidak ada. */
  namaChat: (nodeId: number) => string | null
  penampil: PenampilNotifikasi
  jendelaFokus: () => boolean
  /** Id chat yang sedang terbuka di jendela, `null` bila tidak ada (panel chat T-032 belum ada). */
  chatDibuka: () => number | null
  /** Dipanggil saat notifikasi diklik. */
  padaKlik: (nodeId: number) => void
}

/** Pasang notifikasi: tampilkan lewat `penampil` hanya saat keputusan murni mengizinkan. Mengembalikan fungsi berhenti. */
export function mulaiNotifikasi(dep: DependensiNotifikasi): () => void {
  const terakhir = new Map<number, StatusNotifikasi>()

  const berhenti = dep.berlangganan((p) => {
    const hasil = putuskanNotifikasi({
      ke: p.ke,
      terakhirDinotifikasi: terakhir.get(p.nodeId) ?? null,
      jendelaFokus: dep.jendelaFokus(),
      chatSedangDibuka: dep.chatDibuka() === p.nodeId
    })
    if (hasil.terakhirDinotifikasi === null) terakhir.delete(p.nodeId)
    else terakhir.set(p.nodeId, hasil.terakhirDinotifikasi)

    if (hasil.notifikasi === null) return
    const nama = dep.namaChat(p.nodeId)
    if (nama === null) return
    dep.penampil.tampilkan(susunNotifikasi(hasil.notifikasi, nama), () => dep.padaKlik(p.nodeId))
  })

  return () => {
    berhenti()
    terakhir.clear()
  }
}
