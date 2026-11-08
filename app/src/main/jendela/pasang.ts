/**
 * Pemasangan pengingat keadaan jendela ke Electron (T-116). Logika murninya ada di `keadaan.ts`.
 *
 * Saat dibuka, `keadaanAwal()` membaca `jendela.json` lalu merapikannya terhadap layar yang
 * terpasang sekarang. Selama aplikasi jalan, posisi/ukuran/maksimal dicatat ulang setiap kali
 * jendela dipindah, diubah ukurannya, atau di-maximize (ditunda sebentar supaya tidak menulis
 * berkas puluhan kali saat mouse menyeret), dan sekali lagi tepat sebelum jendela ditutup.
 */
import { app, screen, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { UKURAN_JENDELA } from '@shared/konstanta'
import { bacaKeadaan, rapikanKeadaan, tulisKeadaan, type KeadaanTerpakai } from './keadaan'

/** Jeda menulis berkas setelah jendela berhenti bergerak (ms). */
const JEDA_SIMPAN_MS = 500

export function jalurKeadaanJendela(): string {
  return join(app.getPath('userData'), 'jendela.json')
}

/** Keadaan yang harus dipakai saat membuka jendela. Hanya boleh dipanggil setelah app siap. */
export function keadaanAwal(jalur: string): KeadaanTerpakai {
  const layar = screen.getAllDisplays().map(({ workArea }) => ({
    x: workArea.x,
    y: workArea.y,
    lebar: workArea.width,
    tinggi: workArea.height
  }))
  return rapikanKeadaan(bacaKeadaan(jalur), layar, {
    lebar: UKURAN_JENDELA.minimumLebar,
    tinggi: UKURAN_JENDELA.minimumTinggi
  })
}

/**
 * Catat keadaan jendela ke berkas. Minimize tidak ikut dipulihkan: aplikasi yang terbuka
 * langsung tersembunyi terlihat seperti gagal jalan. Yang diingat hanya posisi, ukuran, dan
 * maksimal / tidak.
 */
export function pasangSimpanKeadaan(jendela: BrowserWindow, jalur: string): void {
  let pewaktu: NodeJS.Timeout | null = null

  const simpan = (): void => {
    if (pewaktu) {
      clearTimeout(pewaktu)
      pewaktu = null
    }
    if (jendela.isDestroyed()) return
    // getNormalBounds() tetap memberi ukuran/posisi "belum maximize", jadi aman saat maximize.
    const { x, y, width, height } = jendela.getNormalBounds()
    tulisKeadaan(jalur, { x, y, lebar: width, tinggi: height, maksimal: jendela.isMaximized() })
  }

  const jadwalkan = (): void => {
    if (pewaktu) clearTimeout(pewaktu)
    pewaktu = setTimeout(simpan, JEDA_SIMPAN_MS)
    pewaktu.unref()
  }

  jendela.on('resize', jadwalkan)
  jendela.on('move', jadwalkan)
  jendela.on('maximize', jadwalkan)
  jendela.on('unmaximize', jadwalkan)
  jendela.on('close', simpan)
  jendela.on('closed', () => {
    if (pewaktu) clearTimeout(pewaktu)
    pewaktu = null
  })
}
