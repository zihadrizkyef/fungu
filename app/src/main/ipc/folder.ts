import { app, BrowserWindow, dialog, ipcMain, type OpenDialogOptions } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { KANAL } from '@shared/ipc'
import { folderYangAda } from '../agent/folder-kerja'

/** Folder yang terakhir dipilih, berlaku global untuk semua chat. Disimpan di userData. */
const berkasFolderTerakhir = (): string => join(app.getPath('userData'), 'folder-terakhir.json')

function bacaFolderTerakhir(): string | undefined {
  try {
    const { folder } = JSON.parse(readFileSync(berkasFolderTerakhir(), 'utf8')) as {
      folder?: unknown
    }
    return typeof folder === 'string' && existsSync(folder) ? folder : undefined
  } catch {
    return undefined
  }
}

function simpanFolderTerakhir(folder: string): void {
  try {
    writeFileSync(berkasFolderTerakhir(), JSON.stringify({ folder }), 'utf8')
  } catch {
    // Gagal menyimpan tidak boleh menggagalkan pemilihan folder.
  }
}

/**
 * Pilih folder kerja lewat dialog Windows. Mengembalikan path lengkap atau `null` bila
 * user membatalkan. Folder disimpan oleh pemanggil lewat `node:ubah` (`folder_kerja`).
 * Dialog selalu dibuka di folder terakhir yang dipilih (global).
 */
export function daftarkanIpcFolder(): void {
  ipcMain.handle(KANAL.folderAda, (_e, paths: unknown) => folderYangAda(paths))
  ipcMain.handle(KANAL.folderPilih, async (e) => {
    const jendela = BrowserWindow.fromWebContents(e.sender)
    const opsi: OpenDialogOptions = {
      title: 'Pilih folder kerja untuk chat ini',
      buttonLabel: 'Pakai folder ini',
      defaultPath: bacaFolderTerakhir(),
      properties: ['openDirectory', 'createDirectory']
    }
    const hasil = jendela
      ? await dialog.showOpenDialog(jendela, opsi)
      : await dialog.showOpenDialog(opsi)
    const pertama = hasil.filePaths[0]
    if (hasil.canceled || !pertama) return null
    simpanFolderTerakhir(pertama)
    return pertama
  })
}
