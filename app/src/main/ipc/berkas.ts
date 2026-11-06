import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, dialog, shell, ipcMain } from 'electron'
import type { SaveDialogOptions } from 'electron'
import { KANAL } from '@shared/ipc'
import { BATAS_SUMBER_GAMBAR, rapikanNamaGambar } from '@shared/gambar'
import type { HasilBukaBerkas, HasilIzinkanBerkas, HasilUnduhGambar } from '@shared/tipe'
import { izinChat, izinkanBerkasLuar } from './izin-luar'
import { folderEfektif } from '../db/node-repo'
import {
  argumenBerkas,
  BerkasError,
  cariProgram,
  exeDariShim,
  pecahPerintahEditor,
  selesaikanBerkas
} from './berkas-aturan'
import { GambarError, labelJenisGambar, siapkanGambar } from './gambar-aturan'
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
    // Explorer cuma menunjukkan lokasi (tidak membaca/menjalankan isi), jadi boleh untuk
    // berkas di mana pun, dengan atau tanpa folder kerja.
    if (mode === 'explorer') {
      const folder = folderEfektif(nodeId)
      const target = path.isAbsolute(jalur.trim())
        ? path.resolve(jalur.trim())
        : folder
          ? path.resolve(folder, jalur.trim())
          : null
      if (target === null) {
        throw new BerkasError(
          'folder',
          'Path relatif butuh folder kerja, dan chat ini belum punya.'
        )
      }
      if (!fs.existsSync(target)) {
        throw new BerkasError('tidak_ada', `Berkas "${jalur}" tidak ditemukan.`)
      }
      shell.showItemInFolder(target)
      return { cara: 'explorer', path: target }
    }
    // Folder kerja dicek di dalam `selesaikanBerkas`: tanpa folder, tidak ada yang dibuka.
    const siap = selesaikanBerkas(folderEfektif(nodeId), jalur, nomorBaris(m.baris), {
      izin: izinChat(nodeId)
    })
    return bukaDiEditor(siap.path, siap.baris, m.editor)
  })

  // Klik "Izinkan" di kartu berkas luar folder kerja (T-087). Izin hanya hidup di memori main.
  ipcMain.handle(KANAL.berkasIzinkan, (_e, minta: unknown): HasilIzinkanBerkas => {
    const m = objekValid(minta, 'permintaan')
    const nodeId = idValid(m.node_id, 'node_id')
    const jalur = teksValid(m.path, 'path', 1000)
    return { path: izinkanBerkasLuar(nodeId, jalur).path }
  })

  ipcMain.handle(KANAL.berkasUnduhGambar, async (e, minta: unknown): Promise<HasilUnduhGambar> => {
    const m = objekValid(minta, 'permintaan')
    const nodeId = idValid(m.node_id, 'node_id')
    // Data URL base64 panjang; batasnya sudah memperhitungkan 32 MB isi gambar.
    const sumber = teksValid(m.sumber, 'sumber', BATAS_SUMBER_GAMBAR)

    let siap: { isi: Buffer; ekstensi: string }
    try {
      // Sumber `http(s)` ditolak di sini, bukan diunduh: tidak ada `fetch` sama sekali.
      siap = siapkanGambar(sumber, folderEfektif(nodeId), { izin: izinChat(nodeId) })
    } catch (err) {
      if (err instanceof GambarError) return { cara: 'gagal', pesan: err.message }
      throw err
    }

    const nama = rapikanNamaGambar(m.nama, siap.ekstensi)
    const opsi: SaveDialogOptions = {
      title: 'Simpan gambar dari jawaban',
      buttonLabel: 'Simpan',
      defaultPath: nama,
      filters: [
        { name: labelJenisGambar(siap.ekstensi), extensions: [siap.ekstensi] },
        { name: 'Semua berkas', extensions: ['*'] }
      ],
      properties: ['createDirectory', 'showOverwriteConfirmation']
    }
    const jendela = BrowserWindow.fromWebContents(e.sender)
    const hasil = jendela
      ? await dialog.showSaveDialog(jendela, opsi)
      : await dialog.showSaveDialog(opsi)
    if (hasil.canceled || !hasil.filePath) return { cara: 'batal' }

    try {
      await fs.promises.writeFile(hasil.filePath, siap.isi)
    } catch (err) {
      const pesan = err instanceof Error ? err.message : String(err)
      return { cara: 'gagal', pesan: `Gambar gagal disimpan: ${pesan}` }
    }
    return { cara: 'tersimpan', path: hasil.filePath }
  })
}
