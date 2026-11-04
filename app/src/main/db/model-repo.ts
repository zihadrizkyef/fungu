import type { ModelMasuk, ModelProvider } from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan, transaksi } from './koneksi'

const KOLOM = 'id, provider_id, nama, konteks, keluaran, effort, lain, urutan'

/** Di database, `effort` disimpan sebagai JSON daftar level. Rusak = dianggap kosong. */
export function uraiLevel(teks: string | null): string[] {
  if (!teks) return []
  try {
    const nilai: unknown = JSON.parse(teks)
    if (!Array.isArray(nilai)) return []
    return nilai.filter((v): v is string => typeof v === 'string')
  } catch {
    return []
  }
}

/** Sebaliknya: daftar level → teks JSON untuk kolom `effort`. */
export function tulisLevel(level: string[] | undefined): string {
  return JSON.stringify(level ?? [])
}

type BarisModel = Omit<ModelProvider, 'effort'> & { effort: string }

const keModel = (b: BarisModel): ModelProvider => ({ ...b, effort: uraiLevel(b.effort) })

export function daftarModel(providerId: number): ModelProvider[] {
  return barisBanyak<BarisModel>(
    `SELECT ${KOLOM} FROM provider_model WHERE provider_id = ? ORDER BY urutan, id`,
    providerId
  ).map(keModel)
}

export function ambilModel(id: number): ModelProvider | undefined {
  const baris = barisSatu<BarisModel>(`SELECT ${KOLOM} FROM provider_model WHERE id = ?`, id)
  return baris ? keModel(baris) : undefined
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
        tulisLevel(m.effort),
        i
      )
    })
    return daftarModel(providerId)
  })
}

export function hapusModel(id: number): void {
  jalankan('DELETE FROM provider_model WHERE id = ?', id)
}
