import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { SesiUbah } from '@shared/tipe'
import * as repo from '../db/sesi-repo'
import { idValid, objekValid } from './validasi'

const STATUS = ['jalan', 'butuh_kamu', 'nunggu', 'beres', 'kendala'] as const

export function daftarkanIpcSesi(): void {
  ipcMain.handle(
    KANAL.sesiAmbil,
    (_e, nodeId: unknown) => repo.ambilSesi(idValid(nodeId, 'node_id')) ?? null
  )
  ipcMain.handle(KANAL.sesiDaftar, () => repo.daftarSesi())
  ipcMain.handle(KANAL.sesiUbah, (_e, nodeId: unknown, ubah: unknown) =>
    repo.ubahSesi(idValid(nodeId, 'node_id'), ubahSesi(objekValid(ubah, 'ubah')))
  )
}

/** Hanya kolom yang boleh diubah UI. Perubahan provider/model nanti lewat kanal sendiri. */
function ubahSesi(d: Record<string, unknown>): SesiUbah {
  const hasil: SesiUbah = {}
  if (typeof d.status === 'string' && (STATUS as readonly string[]).includes(d.status)) {
    hasil.status = d.status as SesiUbah['status']
  }
  if (typeof d.ringkasan === 'string' || d.ringkasan === null) hasil.ringkasan = d.ringkasan
  if (typeof d.model === 'string' || d.model === null) hasil.model = d.model
  return hasil
}
