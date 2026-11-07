import type { JenisProvider, Provider, ProviderBaru, ProviderUbah } from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan } from './koneksi'

const KOLOM = 'id, nama, jenis, base_url, model_default, ref_kunci, aktif'

export function daftarProvider(): Provider[] {
  return barisBanyak<Provider>(`SELECT ${KOLOM} FROM provider ORDER BY id`)
}

export function ambilProvider(id: number): Provider | undefined {
  return barisSatu<Provider>(`SELECT ${KOLOM} FROM provider WHERE id = ?`, id)
}

export function buatProvider(data: ProviderBaru, refKunci: string | null): Provider {
  const { id } = jalankan(
    `INSERT INTO provider (nama, jenis, base_url, model_default, ref_kunci, aktif)
     VALUES (?, ?, ?, ?, ?, ?)`,
    data.nama,
    data.jenis,
    data.base_url ?? null,
    data.model_default ?? null,
    refKunci,
    data.aktif ?? 1
  )
  return ambilProvider(id)!
}

/** Kolom provider yang boleh diubah langsung di tabel; kunci & model punya jalurnya sendiri. */
export type KolomProvider = Omit<ProviderUbah, 'kunci' | 'model'> & { ref_kunci?: string | null }

/** Ubah kolom yang dikirim saja. `ref_kunci` diatur pemanggil (lihat `ipc/provider.ts`). */
export function ubahProvider(id: number, ubah: KolomProvider): Provider {
  const kolom = Object.keys(ubah) as (keyof typeof ubah)[]
  if (kolom.length === 0) return ambilProvider(id)!
  const set = kolom.map((k) => `${k} = ?`).join(', ')
  jalankan(`UPDATE provider SET ${set} WHERE id = ?`, ...kolom.map((k) => ubah[k] ?? null), id)
  return ambilProvider(id)!
}

/** Provider yang masih dipakai sesi tidak boleh dihapus; kembalikan jumlah pemakainya. */
export function jumlahSesiProvider(id: number): number {
  return (
    barisSatu<{ jumlah: number }>('SELECT COUNT(*) AS jumlah FROM sesi WHERE provider_id = ?', id)
      ?.jumlah ?? 0
  )
}

export function hapusProvider(id: number): void {
  jalankan('DELETE FROM provider WHERE id = ?', id)
}

/** Aplikasi baru: satu provider Claude supaya chat bisa langsung jalan tanpa pengaturan dulu. */
export function pastikanProviderBawaan(): void {
  // Nama lama bawaan "Claude (langganan)" dipendekkan jadi "Claude"; user yang sudah mengganti nama tidak disentuh.
  jalankan(
    "UPDATE provider SET nama = 'Claude' WHERE nama = 'Claude (langganan)' AND jenis = 'cli_claude'"
  )
  if (daftarProvider().length > 0) return
  buatProvider({ nama: 'Claude', jenis: 'cli_claude' }, null)
}

/** Provider pertama dengan jenis tertentu, dipakai saat menyiapkan aplikasi baru. */
export function providerJenis(jenis: JenisProvider): Provider | undefined {
  return barisSatu<Provider>(
    `SELECT ${KOLOM} FROM provider WHERE jenis = ? ORDER BY id LIMIT 1`,
    jenis
  )
}
