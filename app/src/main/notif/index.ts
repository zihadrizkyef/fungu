import { BrowserWindow, Notification } from 'electron'
import { padaStatusBerubah } from '../agent/perubahan-status'
import { ambilNode } from '../db/node-repo'
import { chatSedangDibuka, mintaBukaChat } from '../ipc/chat'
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
 * Klik memfokuskan jendela lalu membuka chat-nya (T-065).
 */
export function pasangNotifikasi(ambilJendela: () => BrowserWindow | null): () => void {
  return mulaiNotifikasi({
    berlangganan: padaStatusBerubah,
    namaChat: (id) => ambilNode(id)?.nama ?? null,
    penampil: penampilElectron,
    jendelaFokus: () => ambilJendela()?.isFocused() ?? false,
    chatDibuka: chatSedangDibuka,
    padaKlik: (nodeId) => {
      const j = ambilJendela()
      if (!j) return
      if (j.isMinimized()) j.restore()
      j.show()
      j.focus()
      mintaBukaChat(j, nodeId)
    }
  })
}
