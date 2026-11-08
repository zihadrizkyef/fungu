import { format } from 'node:util'
import type { BrowserWindow } from 'electron'
import { padaEventBaru } from '../agent/arus-event'
import { bacaJejakUi } from '../../shared/jejak-ui'
import { catat } from './log'

/** Jenis event agent yang menandakan kendala dan layak masuk log (K-19). */
export const JENIS_EVENT_KENDALA: ReadonlySet<string> = new Set(['error', 'belum_login'])

/** Pesan galat selengkap mungkin: tumpukan (stack) kalau ada, kalau tidak teksnya. */
export function teksGalat(galat: unknown): string {
  if (galat instanceof Error) return galat.stack ?? `${galat.name}: ${galat.message}`
  return typeof galat === 'string' ? galat : format('%o', galat)
}

/**
 * Pasang pencatatan untuk proses utama: galat tak tertangkap, `console.warn/error`,
 * dan event kendala dari semua adapter agent (stderr CLI ikut karena disimpan di event `error`).
 * Sengaja tidak memasang `uncaughtException` yang menelan galat: Electron tetap menampilkan dialognya.
 */
export function pasangLogProses(): void {
  process.on('uncaughtExceptionMonitor', (galat, asal) => {
    catat('ERROR', 'proses', `Galat tak tertangkap (${asal}): ${teksGalat(galat)}`)
  })
  process.on('unhandledRejection', (alasan) => {
    catat('ERROR', 'proses', `Promise ditolak tanpa penanganan: ${teksGalat(alasan)}`)
  })

  // console.* tetap tampil di terminal dev; salinannya masuk berkas.
  const asal = { warn: console.warn.bind(console), error: console.error.bind(console) }
  console.warn = (...args: unknown[]): void => {
    asal.warn(...args)
    catat('WARN', 'console', format(...args))
  }
  console.error = (...args: unknown[]): void => {
    asal.error(...args)
    catat('ERROR', 'console', format(...args))
  }

  padaEventBaru((e) => {
    if (!JENIS_EVENT_KENDALA.has(e.jenis)) return
    catat('ERROR', `agent chat #${e.nodeId}`, `event ${e.jenis}: ${e.isi}`)
  })
}

/** Catat galat renderer (console.warn/error halaman), proses render mati, dan kegagalan muat halaman. */
export function pasangLogJendela(jendela: BrowserWindow): void {
  const wc = jendela.webContents
  wc.on('console-message', (e) => {
    if (e.level !== 'error' && e.level !== 'warning') return
    const jejak = bacaJejakUi(e.message)
    if (jejak) {
      // Label `chat #id` dicari `bedah-chat.js`; spasi ganda dari formatBaris memisahkannya dari isi.
      const sumber = jejak.chatId === null ? 'ui' : `ui chat #${jejak.chatId}`
      catat('INFO', sumber, `${jejak.aksi} ${jejak.rinci}`.trimEnd())
      return
    }
    catat(
      e.level === 'error' ? 'ERROR' : 'WARN',
      'renderer',
      `${e.message} (${e.sourceId}:${e.lineNumber})`
    )
  })
  wc.on('render-process-gone', (_e, rinci) => {
    catat('ERROR', 'renderer', `Proses render mati: ${rinci.reason} (kode ${rinci.exitCode})`)
  })
  wc.on('did-fail-load', (_e, kode, deskripsi, url) => {
    if (!gagalMuatPerluDicatat(kode)) return
    catat('ERROR', 'renderer', `Gagal memuat ${url}: ${deskripsi} (${kode})`)
  })
}

/**
 * Kode -3 (ERR_ABORTED) = navigasi dibatalkan sebelum selesai (reload/pindah halaman saat masih memuat).
 * Itu kejadian biasa, bukan galat; mencatatnya sebagai ERROR hanya jadi derau di log.
 */
export function gagalMuatPerluDicatat(kode: number): boolean {
  return kode !== -3
}
