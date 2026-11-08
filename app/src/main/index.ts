import { join } from 'node:path'
import { app, BrowserWindow, nativeTheme, shell } from 'electron'
import { NAMA_APP, UKURAN_JENDELA, WARNA_LATAR, WARNA_LATAR_GELAP } from '@shared/konstanta'
import { KANAL } from '@shared/ipc'
import { pasangJudulOtomatis } from './agent/judul-otomatis'
import { pengelolaSesi } from './agent/pengelola-tunggal'
import { mulaiArsipOtomatis } from './db/arsip-otomatis'
import { bukaDb, tutupDb } from './db/koneksi'
import { pastikanProviderBawaan } from './db/provider-repo'
import { daftarkanIpc } from './ipc'
import { catat, mulaiLog } from './log/log'
import { pasangLogJendela, pasangLogProses } from './log/pasang'
import { pasangSiaranEvent } from './ipc/event'
import { keadaanAwal, jalurKeadaanJendela, pasangSimpanKeadaan } from './jendela/pasang'
import { pasangNotifikasi } from './notif'
import { mulaiPantauBerkasProvider } from './provider-berkas/pantau'
import { buatProvider, daftarTampil, hapusProvider, ubahProvider } from './ipc/provider'

let jendelaUtama: BrowserWindow | null = null

// Ikon jendela/taskbar: di build terpasang ada di resources/, di mode dev ada di app/build/.
function lokasiIkon(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'icon.ico')
    : join(app.getAppPath(), 'build/icon.ico')
}

function buatJendela(): void {
  // Posisi, ukuran, dan maksimal diingat sejak sesi sebelumnya (T-116).
  const jalurKeadaan = jalurKeadaanJendela()
  const { batas, maksimal } = keadaanAwal(jalurKeadaan)

  jendelaUtama = new BrowserWindow({
    width: batas?.lebar ?? UKURAN_JENDELA.lebar,
    height: batas?.tinggi ?? UKURAN_JENDELA.tinggi,
    // Tanpa x/y, Electron menengahkan jendela di layar utama.
    ...(batas ? { x: batas.x, y: batas.y } : {}),
    minWidth: UKURAN_JENDELA.minimumLebar,
    minHeight: UKURAN_JENDELA.minimumTinggi,
    show: false,
    title: NAMA_APP,
    icon: lokasiIkon(),
    backgroundColor: nativeTheme.shouldUseDarkColors ? WARNA_LATAR_GELAP : WARNA_LATAR,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  pasangLogJendela(jendelaUtama)
  pasangSimpanKeadaan(jendelaUtama, jalurKeadaan)

  // Jangan tampilkan jendela putih kosong: tunggu halaman siap.
  jendelaUtama.once('ready-to-show', () => {
    if (!jendelaUtama) return
    if (maksimal) jendelaUtama.maximize()
    jendelaUtama.show()
  })

  // Tautan luar dibuka di browser, bukan di dalam aplikasi.
  jendelaUtama.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  jendelaUtama.on('closed', () => {
    jendelaUtama = null
  })

  const urlPengembangan = process.env['ELECTRON_RENDERER_URL']
  if (urlPengembangan) {
    void jendelaUtama.loadURL(urlPengembangan)
  } else {
    void jendelaUtama.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Satu instance saja: membuka aplikasi dua kali akan memfokuskan jendela yang ada.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!jendelaUtama) return
    if (jendelaUtama.isMinimized()) jendelaUtama.restore()
    jendelaUtama.focus()
  })

  // Log ke berkas dipasang paling awal supaya galat saat start pun tercatat (T-097).
  mulaiLog(join(app.getPath('userData'), 'logs'))
  pasangLogProses()
  catat('INFO', 'app', `Fungu ${app.getVersion()} mulai (${app.isPackaged ? 'terpasang' : 'dev'})`)

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.zihad.fungu.desktop')
    // Database dibuka sebelum jendela: kalau migrasi gagal, lebih baik gagal di sini.
    bukaDb(join(app.getPath('userData'), 'fungu.db'))
    pastikanProviderBawaan()
    // Config provider & model juga tersedia sebagai berkas teks untuk agent luar (T-109).
    mulaiPantauBerkasProvider(join(app.getPath('userData'), 'providers.json'), {
      daftar: daftarTampil,
      buat: buatProvider,
      ubah: ubahProvider,
      hapus: hapusProvider
    })
    mulaiArsipOtomatis()
    daftarkanIpc()
    pasangSiaranEvent(() => jendelaUtama)
    pasangNotifikasi(() => jendelaUtama)
    pasangJudulOtomatis({
      padaBerubah: (node) => {
        if (jendelaUtama && !jendelaUtama.isDestroyed()) {
          jendelaUtama.webContents.send(KANAL.nodeBerubah, node)
        }
      }
    })
    buatJendela()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) buatJendela()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => {
    // Hentikan semua agent yang masih hidup supaya tidak ada proses yang tertinggal.
    void pengelolaSesi.hentikanSemua()
    tutupDb()
  })
}
