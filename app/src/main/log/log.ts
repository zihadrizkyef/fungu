import { appendFileSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import {
  BATAS_BERKAS_BYTE,
  berkasKedaluwarsa,
  formatBaris,
  namaBerkasLog,
  type TingkatLog
} from './format'

/**
 * Log diagnostik ke berkas harian (T-097): `<userData>/logs/fungu-YYYY-MM-DD.log`.
 * Tujuannya satu: agent (atau kamu) bisa membaca apa yang terjadi setelah aplikasi ditutup
 * (`node scripts/bedah-chat.js --log`). Menulis log tidak boleh pernah melempar atau mengganggu aplikasi.
 */
let folderLog: string | null = null
/** Hari yang sudah melewati batas ukuran: cukup diberi tahu sekali. */
const penuh = new Set<string>()

/** Siapkan folder log dan buang berkas yang sudah lewat masa simpan. Mengembalikan jalur folder. */
export function mulaiLog(folder: string, sekarang = new Date()): string | null {
  try {
    mkdirSync(folder, { recursive: true })
    for (const nama of berkasKedaluwarsa(readdirSync(folder), sekarang)) {
      try {
        unlinkSync(join(folder, nama))
      } catch {
        // berkas sedang dibuka sesuatu; biarkan sampai mulai berikutnya
      }
    }
    folderLog = folder
    return folder
  } catch {
    folderLog = null
    return null
  }
}

export function folderLogAktif(): string | null {
  return folderLog
}

/** Hentikan pencatatan (dipakai test supaya tidak bocor antar berkas). */
export function hentikanLog(): void {
  folderLog = null
  penuh.clear()
}

/** Tulis satu entri. Aman dipanggil kapan saja, termasuk dari penanganan galat fatal. */
export function catat(
  tingkat: TingkatLog,
  sumber: string,
  pesan: string,
  waktu = new Date()
): void {
  if (!folderLog) return
  try {
    const jalur = join(folderLog, namaBerkasLog(waktu))
    let ukuran = 0
    try {
      ukuran = statSync(jalur).size
    } catch {
      // belum ada: berkas baru
    }
    if (ukuran >= BATAS_BERKAS_BYTE) {
      if (!penuh.has(jalur)) {
        penuh.add(jalur)
        appendFileSync(
          jalur,
          formatBaris(waktu, 'WARN', 'log', 'Berkas log hari ini penuh; entri berikutnya dibuang.')
        )
      }
      return
    }
    appendFileSync(jalur, formatBaris(waktu, tingkat, sumber, pesan))
  } catch {
    // Log yang gagal tidak boleh menjatuhkan aplikasi.
  }
}
