import { contextBridge } from 'electron'
import { NAMA_APP } from '@shared/konstanta'

/**
 * Jembatan aman main ↔ renderer.
 * Renderer tidak pernah menyentuh Node atau Electron langsung; semua lewat sini.
 * Fungsi baru ditambahkan saat benar-benar dipakai UI (lihat T-013).
 */
const api = {
  namaApp: NAMA_APP,
  platform: process.platform,
  versiElectron: process.versions.electron
}

contextBridge.exposeInMainWorld('fungu', api)

export type FunguApi = typeof api
