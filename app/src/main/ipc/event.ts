import type { BrowserWindow } from 'electron'
import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { EventBaru } from '@shared/tipe'
import { padaEventBaru } from '../agent/arus-event'
import { daftarEvent, daftarEventSebelum, daftarEventTerakhir } from '../db/event-repo'
import { idValid, objekValid } from './validasi'

/** Batas aman satu permintaan riwayat. */
const BATAS_MAKS = 500

export function daftarkanIpcEvent(): void {
  ipcMain.handle(KANAL.eventDaftar, (_e, minta: unknown) => {
    const m = permintaan(objekValid(minta, 'permintaan'))
    // Muat bertahap (B09, T-133): `akhir` = N event terakhir, `sebelum` = batch sebelum id itu.
    if (m.akhir) return daftarEventTerakhir(m.node_id, m.batas)
    if (m.sebelum !== undefined) return daftarEventSebelum(m.node_id, m.sebelum, m.batas)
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

/** Permintaan riwayat: node wajib, sisanya pilihan dengan batas aman (B09, T-133). */
function permintaan(d: Record<string, unknown>): {
  node_id: number
  setelah: number
  sebelum: number | undefined
  akhir: boolean
  batas: number
} {
  const setelah = d.setelah
  const sebelum = d.sebelum
  const batas = d.batas
  if (
    setelah !== undefined &&
    (typeof setelah !== 'number' || !Number.isInteger(setelah) || setelah < 0)
  ) {
    throw new Error('setelah harus bilangan bulat 0 atau lebih')
  }
  if (
    sebelum !== undefined &&
    (typeof sebelum !== 'number' || !Number.isInteger(sebelum) || sebelum < 1)
  ) {
    throw new Error('sebelum harus bilangan bulat 1 atau lebih')
  }
  if (batas !== undefined && (typeof batas !== 'number' || !Number.isInteger(batas) || batas < 1)) {
    throw new Error('batas harus bilangan bulat positif')
  }
  return {
    node_id: idValid(d.node_id, 'node_id'),
    setelah: setelah ?? 0,
    sebelum,
    akhir: d.akhir === true,
    batas: Math.min(batas ?? BATAS_MAKS, BATAS_MAKS)
  }
}
