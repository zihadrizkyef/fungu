import { spawn } from 'node:child_process'
import { shell, ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { HasilBukaBerkas } from '@shared/tipe'
import { folderEfektif } from '../db/node-repo'
import {
  argumenBerkas,
  BerkasError,
  cariProgram,
  exeDariShim,
  pecahPerintahEditor,
  selesaikanBerkas
} from './berkas-aturan'
import { bolehSalahSatu, idValid, nomorBaris, objekValid, teksValid } from './validasi'

const MODE = ['editor', 'explorer'] as const

/**
 * Jalankan editor dengan argv (tanpa shell, jadi tidak ada teks yang ditafsirkan shell).
 * Editor tidak ditemukan atau gagal dijalankan → berkas dibuka aplikasi bawaannya
 * (`shell.openPath`). Menunggu sampai proses benar-benar jalan atau gagal, tidak menunggu
 * sampai editornya ditutup.
 */
async function bukaDiEditor(
  jalur: string,
  baris: number | null,
  perintah: unknown
): Promise<HasilBukaBerkas> {
  const argv = pecahPerintahEditor(perintah)
  const program = cariProgram(argv[0]!)
  const exe = program === null ? null : exeDariShim(program)
  if (exe !== null) {
    const anak = spawn(exe, [...argv.slice(1), argumenBerkas(jalur, baris)], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    })
    const jalan = await new Promise<boolean>((selesai) => {
      anak.once('spawn', () => selesai(true))
      anak.once('error', () => selesai(false))
    })
    if (jalan) {
      anak.unref()
      return { cara: 'editor', path: jalur }
    }
  }
  const galat = await shell.openPath(jalur)
  if (galat !== '') throw new BerkasError('gagal', `Berkas tidak bisa dibuka: ${galat}`)
  return { cara: 'sistem', path: jalur }
}

/** Kanal `berkas:buka`: buka satu berkas jawaban agent di editor atau Explorer (T-082). */
export function daftarkanIpcBerkas(): void {
  ipcMain.handle(KANAL.berkasBuka, async (_e, minta: unknown): Promise<HasilBukaBerkas> => {
    const m = objekValid(minta, 'permintaan')
    const nodeId = idValid(m.node_id, 'node_id')
    const mode = m.mode === undefined ? 'editor' : bolehSalahSatu(m.mode, MODE, 'mode')
    const jalur = teksValid(m.path, 'path', 1000)
    // Folder kerja dicek di dalam `selesaikanBerkas`: tanpa folder, tidak ada yang dibuka.
    const siap = selesaikanBerkas(folderEfektif(nodeId), jalur, nomorBaris(m.baris))
    if (mode === 'explorer') {
      shell.showItemInFolder(siap.path)
      return { cara: 'explorer', path: siap.path }
    }
    return bukaDiEditor(siap.path, siap.baris, m.editor)
  })
}
