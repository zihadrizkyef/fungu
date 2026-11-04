import type { ModelMasuk, ModelProvider } from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan, transaksi } from './koneksi'

const KOLOM = 'id, provider_id, nama, konteks, keluaran, effort, lain, urutan'

export function daftarModel(providerId: number): ModelProvider[] {
  return barisBanyak<ModelProvider>(
    `SELECT ${KOLOM} FROM provider_model WHERE provider_id = ? ORDER BY urutan, id`,
    providerId
  )
}

export function ambilModel(id: number): ModelProvider | undefined {
  return barisSatu<ModelProvider>(`SELECT ${KOLOM} FROM provider_model WHERE id = ?`, id)
}

/** Nama model untuk satu provider; dipakai memeriksa `sesi.model`. */
export function modelAda(providerId: number, nama: string): boolean {
  return daftarModel(providerId).some((m) => m.nama === nama)
}

/**
 * Ganti seluruh daftar model satu provider dalam satu transaksi.
 * Urutan mengikuti array. Daftar kosong = provider tidak punya model.
 */
export function gantiModel(providerId: number, daftar: ModelMasuk[]): ModelProvider[] {
  return transaksi(() => {
    jalankan('DELETE FROM provider_model WHERE provider_id = ?', providerId)
    daftar.forEach((m, i) => {
      jalankan(
        `INSERT INTO provider_model (provider_id, nama, konteks, keluaran, effort, urutan)
         VALUES (?, ?, ?, ?, ?, ?)`,
        providerId,
        m.nama,
        m.konteks ?? null,
        m.keluaran ?? null,
        m.effort ?? 'sedang',
        i
      )
    })
    return daftarModel(providerId)
  })
}

export function hapusModel(id: number): void {
  jalankan('DELETE FROM provider_model WHERE id = ?', id)
}
