import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { jawabIzin } from '../agent/izin'
import { teksValid } from './validasi'

/** Jawaban kartu pertanyaan: hanya pasangan teks → teks yang diterima, selain itu diabaikan. */
function jawabanValid(nilai: unknown): Record<string, string> | undefined {
  if (typeof nilai !== 'object' || nilai === null || Array.isArray(nilai)) return undefined
  const hasil: Record<string, string> = {}
  for (const [k, v] of Object.entries(nilai).slice(0, 10)) {
    if (typeof v === 'string') hasil[k.slice(0, 500)] = v.slice(0, 2000)
  }
  return hasil
}

/** Jawab permintaan izin dari panel chat (T-033). */
export function daftarkanIpcIzin(): void {
  ipcMain.handle(
    KANAL.izinJawab,
    (_e, id: unknown, boleh: unknown, terus: unknown, jawaban: unknown) => {
      if (typeof boleh !== 'boolean') throw new Error('boleh harus true atau false')
      return jawabIzin(teksValid(id, 'id', 100), boleh, terus === true, jawabanValid(jawaban))
    }
  )
}
