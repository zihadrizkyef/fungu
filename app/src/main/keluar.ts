/**
 * Penjaga keluar aplikasi (T-126). Tombol X dan menu tray "Keluar Fungu" sama-sama lewat sini:
 * kalau masih ada chat yang bekerja, user ditanya sekali dulu (pilihan user di mockup
 * `design/acuan/Fungu Tray.html`). Selain itu keluar seperti biasa.
 */
import { app, dialog, type BrowserWindow } from 'electron'
import { hitungStatusChat } from './db/sesi-repo'
import { pesanKeluar, ringkasDari, type RingkasChat } from './tray/ringkas'

/** Sudah disetujui keluar: `close` berikutnya tidak boleh ditahan lagi. */
let sedangKeluar = false
/** Sedang menanyakan: cegah dua dialog muncul bersamaan. */
let sedangMenanyakan = false

export function sedangKeluarSekarang(): boolean {
  return sedangKeluar
}

/** Ringkasan status chat untuk tray (dibaca ulang tiap kali menu disegarkan). */
export function ringkasSekarang(): RingkasChat {
  return ringkasDari(hitungStatusChat())
}

/**
 * Keluar dari aplikasi, dengan pertanyaan dulu kalau ada chat yang masih bekerja.
 * `boleh keluar` dipakai juga oleh penutupan jendela: `false` berarti user membatalkan.
 */
export async function mintaKeluar(jendela: BrowserWindow | null): Promise<boolean> {
  if (sedangMenanyakan) return false
  const pesan = pesanKeluar(ringkasSekarang())

  if (pesan) {
    sedangMenanyakan = true
    try {
      const pilihan = {
        type: 'question' as const,
        noLink: true,
        buttons: ['Keluar', 'Batal'],
        defaultId: 1,
        cancelId: 1,
        title: pesan.judul,
        message: pesan.judul,
        detail: pesan.isi
      }
      const { response } = jendela
        ? await dialog.showMessageBox(jendela, pilihan)
        : await dialog.showMessageBox(pilihan)
      if (response !== 0) return false
    } finally {
      sedangMenanyakan = false
    }
  }

  sedangKeluar = true
  app.quit()
  return true
}
