import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { jawabIzin } from '../agent/izin'
import { teksValid } from './validasi'

/** Jawab permintaan izin dari panel chat (T-033). */
export function daftarkanIpcIzin(): void {
  ipcMain.handle(KANAL.izinJawab, (_e, id: unknown, boleh: unknown, terus: unknown) => {
    if (typeof boleh !== 'boolean') throw new Error('boleh harus true atau false')
    return jawabIzin(teksValid(id, 'id', 100), boleh, terus === true)
  })
}
