import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { jawabIzin, aturSelaluIzin } from '../agent/izin'
import { daftarAturanIzin, hapusAturanIzin, tambahAturanIzin } from '../db/aturan-izin-repo'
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

  // "Selalu izinkan (chat ini)" (T-137, C10): statusnya hidup di memori main.
  ipcMain.handle(KANAL.izinSelalu, (_e, nodeId: unknown, aktif: unknown) => {
    if (typeof nodeId !== 'number') throw new Error('nodeId harus angka')
    aturSelaluIzin(nodeId, aktif === true)
  })

  // Aturan izin per folder kerja (T-137, C03): daftar, tambah, hapus dari dialog kelola.
  ipcMain.handle(KANAL.izinAturanDaftar, (_e, folder: unknown) =>
    daftarAturanIzin(teksValid(folder, 'folder', 500))
  )
  ipcMain.handle(KANAL.izinAturanTambah, (_e, folder: unknown, alat: unknown, pola: unknown) =>
    tambahAturanIzin(
      teksValid(folder, 'folder', 500),
      teksValid(alat, 'alat', 100),
      teksValid(pola, 'pola', 300)
    )
  )
  ipcMain.handle(KANAL.izinAturanHapus, (_e, id: unknown) => {
    if (typeof id !== 'number') throw new Error('id harus angka')
    return hapusAturanIzin(id)
  })
}
