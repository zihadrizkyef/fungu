/**
 * Ikon tray Fungu (T-126): jalan pintas buka jendela, ringkasan status, dan keluar.
 *
 * Tombol X jendela tetap menutup Fungu (pilihan user), jadi tray di sini bukan tempat
 * menyembunyikan pekerjaan — gunanya supaya jendela bisa dibuka lagi tanpa mencari di taskbar
 * dan status "butuh kamu" kelihatan sekilas.
 */
import { Menu, Tray, app, nativeImage, type NativeImage } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { barisStatusTray, tooltipTray, type RingkasChat } from './ringkas'

export interface OpsiTray {
  /** Tampilkan (atau buat ulang) jendela utama. */
  bukaJendela: () => void
  /** Ringkasan status chat, dibaca ulang tiap menu disegarkan. */
  ringkas: () => RingkasChat
  /** Dipanggil tombol "Keluar Fungu" di menu tray. */
  padaKeluar: () => void
}

export interface PengendaliTray {
  /** Perbarui tooltip + isi menu (dipanggil setiap status chat berubah). */
  segarkan: () => void
  /** Lepas ikon tray (dipanggil saat aplikasi benar-benar keluar). */
  lepas: () => void
}

/** Ukuran ikon tray Windows: 16 px logis, Electron menaikkan sendiri untuk layar HiDPI. */
const UKURAN_TRAY = 16

/**
 * Ikon tray dari berkas yang memang ikut dikemas. Build terpasang hanya membawa `icon.ico`
 * (extraResources), sedangkan mode dev punya `build/icon.png` yang lebih tajam saat digecilkan.
 */
export function ikonTray(): NativeImage {
  const kandidat = app.isPackaged
    ? [join(process.resourcesPath, 'icon.ico')]
    : [join(app.getAppPath(), 'build/icon.png'), join(app.getAppPath(), 'build/icon.ico')]

  for (const jalur of kandidat) {
    if (!existsSync(jalur)) continue
    const gambar = nativeImage.createFromPath(jalur)
    if (!gambar.isEmpty()) return gambar.resize({ width: UKURAN_TRAY, height: UKURAN_TRAY })
  }
  return nativeImage.createEmpty()
}

export function pasangTray(opsi: OpsiTray): PengendaliTray {
  const tray = new Tray(ikonTray())
  tray.setToolTip('Fungu')

  // Klik kiri = buka/fokuskan jendela; klik kanan menampilkan menu yang sudah terpasang.
  tray.on('click', () => opsi.bukaJendela())

  const segarkan = (): void => {
    const ringkas = opsi.ringkas()
    tray.setToolTip(tooltipTray(ringkas))
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Buka Fungu', click: () => opsi.bukaJendela() },
        { label: barisStatusTray(ringkas), enabled: false },
        { type: 'separator' },
        { label: 'Keluar Fungu', click: () => opsi.padaKeluar() }
      ])
    )
  }

  segarkan()
  return { segarkan, lepas: () => tray.destroy() }
}
