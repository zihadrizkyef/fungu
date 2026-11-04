import type { BrowserWindow } from 'electron'
import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { idAtauNull } from './validasi'

/** Chat yang sedang dibuka di jendela. Dipakai notifikasi supaya tidak mengganggu chat itu (T-065). */
let chatTerbuka: number | null = null

export function chatSedangDibuka(): number | null {
  return chatTerbuka
}

/** Renderer melaporkan chat yang terbuka (atau `null` saat panel ditutup). */
export function daftarkanIpcChat(): void {
  ipcMain.on(KANAL.chatDibuka, (_e, id: unknown) => {
    chatTerbuka = idAtauNull(id, 'node_id')
  })
}

/** Minta renderer membuka satu chat, mis. sesudah notifikasinya diklik. */
export function mintaBukaChat(jendela: BrowserWindow | null, nodeId: number): void {
  if (!jendela || jendela.isDestroyed()) return
  jendela.webContents.send(KANAL.chatBuka, nodeId)
}
