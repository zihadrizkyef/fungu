import type { JenisProvider, ModelMasuk, ProviderBaru, ProviderUbah } from '@shared/tipe'
import { teksValid } from './validasi'

/** Pemeriksa masukan provider, dipakai IPC (`provider.ts`) dan berkas `providers.json` (T-109). */
export const JENIS: readonly JenisProvider[] = [
  'cli_claude',
  'cli_claude_custom',
  'cli_opencode',
  'cli_commandcode',
  'openai_compat'
]

/** Masukan provider baru: nama wajib, jenis salah satu, sisanya pilihan. */
export function masukProvider(d: Record<string, unknown>): ProviderBaru {
  const jenis = JENIS.find((j) => j === d.jenis)
  if (!jenis) throw new Error(`jenis harus salah satu: ${JENIS.join(', ')}`)
  return {
    nama: teksValid(d.nama, 'nama', 100),
    jenis,
    base_url: alamat(d.base_url),
    model_default: teksAtauNull(d.model_default, 'model_default', 100),
    kunci: teksAtauNull(d.kunci, 'kunci', 8000),
    model: bacaModel(d.model)
  }
}

export function masukUbah(d: Record<string, unknown>): ProviderUbah {
  const hasil: ProviderUbah = {}
  if (d.nama !== undefined) hasil.nama = teksValid(d.nama, 'nama', 100)
  if (d.base_url !== undefined) hasil.base_url = alamat(d.base_url)
  if (d.model_default !== undefined) {
    hasil.model_default = teksAtauNull(d.model_default, 'model_default', 100)
  }
  if (d.kunci !== undefined) {
    hasil.kunci = d.kunci === null ? null : teksValid(d.kunci, 'kunci', 8000)
  }
  if (d.model !== undefined) hasil.model = bacaModel(d.model)
  if (d.aktif !== undefined) {
    if (d.aktif !== 0 && d.aktif !== 1) throw new Error('aktif harus 0 atau 1')
    hasil.aktif = d.aktif
  }
  return hasil
}

/** Batas token yang masuk akal; angka lebih besar hampir pasti salah ketik. */
const BATAS_TOKEN = 10_000_000

/** Daftar model: nama wajib unik, konteks/keluaran angka positif atau kosong. */
export function bacaModel(nilai: unknown): ModelMasuk[] {
  if (!Array.isArray(nilai)) throw new Error('model harus berupa daftar')
  const terpakai = new Set<string>()
  return nilai.map((m, i) => {
    if (typeof m !== 'object' || m === null || Array.isArray(m)) {
      throw new Error(`model ke-${i + 1} harus objek`)
    }
    const d = m as Record<string, unknown>
    const nama = teksValid(d.nama, `nama model ke-${i + 1}`, 120)
    if (terpakai.has(nama)) throw new Error(`model “${nama}” ditulis dua kali`)
    terpakai.add(nama)
    const effort = bacaLevel(d.effort, nama)
    return {
      nama,
      konteks: tokenAtauNull(d.konteks, `konteks model “${nama}”`),
      keluaran: tokenAtauNull(d.keluaran, `keluaran model “${nama}”`),
      effort
    }
  })
}

/** Batas jumlah level effort per model; lebih dari ini hampir pasti salah isi. */
const BATAS_LEVEL = 8

/**
 * Daftar level effort milik satu model, mis. ['low','med','high'] atau ['on','off'].
 * Sengaja bebas: tiap penyedia punya penamaan sendiri.
 */
function bacaLevel(nilai: unknown, namaModel: string): string[] {
  if (nilai === undefined || nilai === null) return []
  if (!Array.isArray(nilai)) throw new Error(`effort model “${namaModel}” harus berupa daftar`)
  if (nilai.length > BATAS_LEVEL) {
    throw new Error(`effort model “${namaModel}” maksimal ${BATAS_LEVEL} level`)
  }
  const hasil: string[] = []
  for (const isi of nilai) {
    if (typeof isi !== 'string') throw new Error(`effort model “${namaModel}” harus teks`)
    const bersih = isi.trim().toLowerCase()
    if (bersih === '') continue
    if (bersih.length > 24) {
      throw new Error(`level effort “${bersih.slice(0, 24)}…” terlalu panjang (maks 24)`)
    }
    if (!hasil.includes(bersih)) hasil.push(bersih)
  }
  return hasil
}

/** Jumlah token: kosong boleh, kalau ada harus bilangan bulat positif yang wajar. */
function tokenAtauNull(nilai: unknown, nama: string): number | null {
  if (nilai === null || nilai === undefined || nilai === '') return null
  if (typeof nilai !== 'number' || !Number.isInteger(nilai) || nilai < 1 || nilai > BATAS_TOKEN) {
    throw new Error(`${nama} harus bilangan bulat 1..${BATAS_TOKEN}`)
  }
  return nilai
}

function teksAtauNull(nilai: unknown, nama: string, maks: number): string | null {
  if (nilai === null || nilai === undefined || nilai === '') return null
  return teksValid(nilai, nama, maks)
}

/** Base URL gateway: kosong boleh, kalau diisi harus http/https. */
function alamat(nilai: unknown): string | null {
  const teks = teksAtauNull(nilai, 'base_url', 300)
  if (teks === null) return null
  if (!/^https?:\/\//i.test(teks)) throw new Error('base_url harus diawali http:// atau https://')
  return teks.replace(/\/+$/, '')
}
