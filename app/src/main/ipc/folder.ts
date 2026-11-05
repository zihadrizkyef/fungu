import { BrowserWindow, dialog, ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { folderYangAda } from '../agent/folder-kerja'

/**
 * Pilih folder kerja lewat dialog Windows. Mengembalikan path lengkap atau `null` bila
 * user membatalkan. Folder disimpan oleh pemanggil lewat `node:ubah` (`folder_kerja`).
 */
export function daftarkanIpcFolder(): void {
  ipcMain.handle(KANAL.folderAda, (_e, paths: unknown) => folderYangAda(paths))
  ipcMain.handle(KANAL.folderPilih, async (e) => {
    const jendela = BrowserWindow.fromWebContents(e.sender)
    const hasil = jendela
      ? await dialog.showOpenDialog(jendela, {
          title: 'Pilih folder kerja untuk chat ini',
          buttonLabel: 'Pakai folder ini',
          properties: ['openDirectory', 'createDirectory']
        })
      : await dialog.showOpenDialog({
          title: 'Pilih folder kerja untuk chat ini',
          buttonLabel: 'Pakai folder ini',
          properties: ['openDirectory', 'createDirectory']
        })
    const pertama = hasil.filePaths[0]
    return hasil.canceled || !pertama ? null : pertama
  })
}
