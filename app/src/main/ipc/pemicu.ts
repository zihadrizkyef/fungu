import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { PerintahClaude } from '@shared/tipe'
import { daftarPerintahClaude } from '../agent/claude/daftar-perintah'
import { folderEfektif } from '../db/node-repo'
import { cocokkanBerkas, pindaiBerkas } from './pemicu-aturan'
import { idValid } from './validasi'

/** Pindaian disimpan sebentar per folder: mengetik `@abc` memanggil kanal ini tiap huruf. */
const UMUR_PINDAIAN_MS = 10_000
const pindaian = new Map<string, { waktu: number; berkas: string[] }>()

function berkasDi(folder: string): string[] {
  const ada = pindaian.get(folder)
  if (ada && Date.now() - ada.waktu < UMUR_PINDAIAN_MS) return ada.berkas
  const berkas = pindaiBerkas(folder)
  pindaian.set(folder, { waktu: Date.now(), berkas })
  return berkas
}

/** Kanal menu pemicu komposer: `/` (perintah, skill, plugin) dan `@` (berkas), T-106. */
export function daftarkanIpcPemicu(): void {
  ipcMain.handle(
    KANAL.pemicuPerintah,
    async (_e, nodeId: unknown): Promise<PerintahClaude[]> =>
      (await daftarPerintahClaude(folderEfektif(idValid(nodeId, 'node_id')))) ?? []
  )

  ipcMain.handle(KANAL.pemicuBerkas, (_e, nodeId: unknown, kueri: unknown): string[] => {
    const folder = folderEfektif(idValid(nodeId, 'node_id'))
    if (folder === null) return []
    return cocokkanBerkas(berkasDi(folder), typeof kueri === 'string' ? kueri.slice(0, 200) : '')
  })
}
