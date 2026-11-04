import { join } from 'node:path'
import { app, safeStorage } from 'electron'
import type { SimpananKunci } from './simpanan'

let aktif: SimpananKunci | null = null

/**
 * Simpanan kunci milik aplikasi: berkas `rahasia.bin` di folder data Fungu,
 * dienkripsi `safeStorage` (DPAPI di Windows). Dibuat sekali, lalu dipakai ulang.
 */
export function simpananKunci(): SimpananKunci {
  if (!aktif) {
    aktif = {
      jalur: join(app.getPath('userData'), 'rahasia.bin'),
      enkriptor: {
        tersedia: () => safeStorage.isEncryptionAvailable(),
        enkripsi: (teks) => safeStorage.encryptString(teks),
        dekripsi: (data) => safeStorage.decryptString(data)
      }
    }
  }
  return aktif
}
