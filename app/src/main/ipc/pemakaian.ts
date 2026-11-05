import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { ringkasPemakaian } from '../db/pemakaian-repo'

/** Ringkasan biaya, token, dan kuota untuk kartu, panel chat, dan chip kuota (T-051). */
export function daftarkanIpcPemakaian(): void {
  ipcMain.handle(KANAL.pemakaianRingkas, () => ringkasPemakaian())
}
