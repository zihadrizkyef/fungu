/** Pemeriksaan data dari renderer. Renderer tidak dipercaya: semua argumen dicek dulu. */

import { BATAS_BARIS } from '@shared/berkas'

export function idValid(nilai: unknown, nama = 'id'): number {
  if (typeof nilai !== 'number' || !Number.isInteger(nilai) || nilai < 1) {
    throw new Error(`${nama} harus bilangan bulat positif`)
  }
  return nilai
}

export function idAtauNull(nilai: unknown, nama = 'id'): number | null {
  if (nilai === null || nilai === undefined) return null
  return idValid(nilai, nama)
}

export function teksValid(nilai: unknown, nama: string, maks = 500): string {
  if (typeof nilai !== 'string') throw new Error(`${nama} harus teks`)
  const bersih = nilai.trim()
  if (bersih.length === 0) throw new Error(`${nama} tidak boleh kosong`)
  if (bersih.length > maks) throw new Error(`${nama} terlalu panjang (maks ${maks})`)
  return bersih
}

export function objekValid(nilai: unknown, nama: string): Record<string, unknown> {
  if (typeof nilai !== 'object' || nilai === null || Array.isArray(nilai)) {
    throw new Error(`${nama} harus objek`)
  }
  return nilai as Record<string, unknown>
}

export function bolehSalahSatu<T extends string>(
  nilai: unknown,
  pilihan: readonly T[],
  nama: string
): T {
  if (typeof nilai !== 'string' || !pilihan.includes(nilai as T)) {
    throw new Error(`${nama} harus salah satu: ${pilihan.join(', ')}`)
  }
  return nilai as T
}

/** Nomor baris opsional (1…1.000.000); `null` kalau tidak disebut. */
export function nomorBaris(nilai: unknown): number | null {
  if (nilai === null || nilai === undefined) return null
  if (typeof nilai !== 'number' || !Number.isInteger(nilai) || nilai < 1 || nilai > BATAS_BARIS) {
    throw new Error(`baris harus bilangan bulat 1 sampai ${BATAS_BARIS}`)
  }
  return nilai
}
