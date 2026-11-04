import type { BrowserWindow } from 'electron'
import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { EventBaru } from '@shared/tipe'
import { padaEventBaru } from '../agent/arus-event'
import { daftarEvent } from '../db/event-repo'
import { idValid, objekValid } from './validasi'

/** Batas aman satu permintaan riwayat. */
const BATAS_MAKS = 500

export function daftarkanIpcEvent(): void {
  ipcMain.handle(KANAL.eventDaftar, (_e, minta: unknown) => {
    const m = permintaan(objekValid(minta, 'permintaan'))
    return daftarEvent(m.node_id, { setelah: m.setelah, batas: m.batas })
  })
}

/** Teruskan event baru dari adapter ke panel chat di jendela utama. */
export function pasangSiaranEvent(dapatkanJendela: () => BrowserWindow | null): () => void {
  return padaEventBaru((e) => {
    const jendela = dapatkanJendela()
    if (!jendela || jendela.isDestroyed()) return
    const kirim: EventBaru = {
      node_id: e.nodeId,
      jenis: e.jenis,
      isi: e.isi,
      parent_tool_id: e.parentToolId,
      id: e.tersimpan?.id ?? null
    }
    jendela.webContents.send(KANAL.eventBaru, kirim)
  })
}

/** Permintaan riwayat: node wajib, `setelah` dan `batas` pilihan dengan batas aman. */
function permintaan(d: Record<string, unknown>): {
  node_id: number
  setelah: number
  batas: number
} {
  const setelah = d.setelah
  const batas = d.batas
  if (
    setelah !== undefined &&
    (typeof setelah !== 'number' || !Number.isInteger(setelah) || setelah < 0)
  ) {
    throw new Error('setelah harus bilangan bulat 0 atau lebih')
  }
  if (batas !== undefined && (typeof batas !== 'number' || !Number.isInteger(batas) || batas < 1)) {
    throw new Error('batas harus bilangan bulat positif')
  }
  return {
    node_id: idValid(d.node_id, 'node_id'),
    setelah: setelah ?? 0,
    batas: Math.min(batas ?? BATAS_MAKS, BATAS_MAKS)
  }
}
