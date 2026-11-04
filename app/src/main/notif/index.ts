import { BrowserWindow, Notification } from 'electron'
import { padaStatusBerubah } from '../agent/perubahan-status'
import { ambilNode } from '../db/node-repo'
import { mulaiNotifikasi, type PenampilNotifikasi } from './pengelola-notif'

const penampilElectron: PenampilNotifikasi = {
  tampilkan(isi, padaKlik) {
    if (!Notification.isSupported()) return
    const n = new Notification({ title: isi.judul, body: isi.isi })
    n.on('click', padaKlik)
    n.show()
  }
}

/**
 * Pasang notifikasi Windows untuk chat "butuh kamu" / "ada kendala" (T-050).
 * Klik hanya memfokuskan jendela; membuka chat tertentu menunggu panel chat (T-032).
 */
export function pasangNotifikasi(ambilJendela: () => BrowserWindow | null): () => void {
  return mulaiNotifikasi({
    berlangganan: padaStatusBerubah,
    namaChat: (id) => ambilNode(id)?.nama ?? null,
    penampil: penampilElectron,
    jendelaFokus: () => ambilJendela()?.isFocused() ?? false,
    chatDibuka: () => null,
    padaKlik: () => {
      const j = ambilJendela()
      if (!j) return
      if (j.isMinimized()) j.restore()
      j.show()
      j.focus()
    }
  })
}
