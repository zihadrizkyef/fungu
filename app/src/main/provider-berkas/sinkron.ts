/**
 * `providers.json` (T-109): config provider & model dalam satu berkas teks, supaya agent luar
 * (opencode, Cursor, Claude Code, dll.) bisa membaca dan mengubahnya tanpa menyentuh database.
 *
 * Bagian ini murni: tanpa Electron dan tanpa disk. Pemantau berkasnya ada di `pantau.ts`.
 * Kunci API **tidak pernah** masuk berkas ini; hanya `ada_kunci` (tanda, bukan nilai).
 */
import type { ModelMasuk, ProviderBaru, ProviderTampil, ProviderUbah } from '@shared/tipe'
import { JENIS, bacaModel, masukProvider } from '../ipc/provider-masukan'

export const VERSI_BERKAS = 1

export interface ModelBerkas {
  nama: string
  konteks: number | null
  keluaran: number | null
  effort: string[]
}

export interface ProviderBerkas {
  nama: string
  jenis: string
  base_url: string | null
  model_default: string | null
  aktif: number
  /** Hanya info dari aplikasi; diabaikan saat membaca. Kunci diisi lewat UI Fungu. */
  ada_kunci?: boolean
  model: ModelBerkas[]
  /** `true` = hapus provider ini (ditolak kalau masih dipakai chat). */
  hapus?: boolean
}

export interface IsiBerkas {
  versi: number
  provider: ProviderBerkas[]
}

/** Operasi ke aplikasi; di test diganti tiruan, di aplikasi memakai fungsi `ipc/provider.ts`. */
export interface OperasiProvider {
  daftar(): ProviderTampil[]
  buat(data: ProviderBaru): unknown
  ubah(id: number, ubah: ProviderUbah): unknown
  hapus(id: number): void
}

export interface HasilSinkron {
  dibuat: string[]
  diubah: string[]
  dihapus: string[]
  /** Satu kalimat per masalah; entri yang bermasalah dilewati, sisanya tetap diproses. */
  galat: string[]
}

const CATATAN =
  'Ubah berkas ini untuk mengatur provider & model Fungu. Kunci API TIDAK boleh ditulis di sini: isi lewat Fungu (Pengaturan). Provider dikenali dari "nama". Untuk menghapus, tambahkan "hapus": true. Entri yang tidak disebut tidak disentuh.'

/** Isi berkas dari data aplikasi: urut seperti di database, tanpa kunci apa pun. */
export function eksporBerkas(daftar: ProviderTampil[]): string {
  const isi = {
    versi: VERSI_BERKAS,
    catatan: CATATAN,
    jenis_yang_ada: JENIS,
    provider: daftar.map((p) => ({
      nama: p.nama,
      jenis: p.jenis,
      base_url: p.base_url,
      model_default: p.model_default,
      aktif: p.aktif,
      ada_kunci: p.ada_kunci,
      model: p.model.map((m) => ({
        nama: m.nama,
        konteks: m.konteks,
        keluaran: m.keluaran,
        effort: m.effort
      }))
    }))
  }
  return JSON.stringify(isi, null, 2) + '\n'
}

/** Baca teks berkas jadi struktur; melempar galat berbahasa manusia kalau bukan JSON/bentuknya salah. */
export function bacaBerkas(teks: string): IsiBerkas {
  let data: unknown
  try {
    data = JSON.parse(teks)
  } catch (e) {
    throw new Error(`Bukan JSON yang valid: ${(e as Error).message}`, { cause: e })
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('Isi berkas harus objek dengan daftar "provider"')
  }
  const d = data as Record<string, unknown>
  if (d.versi !== undefined && d.versi !== VERSI_BERKAS) {
    throw new Error(`"versi" ${String(d.versi)} belum dikenal (yang didukung: ${VERSI_BERKAS})`)
  }
  if (!Array.isArray(d.provider)) throw new Error('"provider" harus berupa daftar')
  return { versi: VERSI_BERKAS, provider: d.provider as ProviderBerkas[] }
}

const SAMA = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

function modelSekarang(p: ProviderTampil): ModelMasuk[] {
  return p.model.map((m) => ({
    nama: m.nama,
    konteks: m.konteks,
    keluaran: m.keluaran,
    effort: m.effort
  }))
}

/** Kunci yang tidak boleh ada di berkas: menulis rahasia di teks biasa ditolak, bukan disimpan. */
const KUNCI_TERLARANG = ['kunci', 'api_key', 'apikey', 'token', 'ref_kunci', 'password']

/** Samakan aplikasi dengan isi berkas. Entri bermasalah dilewati dan dilaporkan di `galat`. */
export function terapkanBerkas(isi: IsiBerkas, ops: OperasiProvider): HasilSinkron {
  const hasil: HasilSinkron = { dibuat: [], diubah: [], dihapus: [], galat: [] }
  const terlihat = new Set<string>()

  isi.provider.forEach((mentah, i) => {
    const label = `provider ke-${i + 1}`
    try {
      if (typeof mentah !== 'object' || mentah === null || Array.isArray(mentah)) {
        throw new Error('harus objek')
      }
      const d = mentah as unknown as Record<string, unknown>
      const nama = typeof d.nama === 'string' ? d.nama.trim() : ''
      if (nama === '') throw new Error('"nama" wajib diisi')
      if (terlihat.has(nama)) throw new Error(`“${nama}” ditulis dua kali`)
      terlihat.add(nama)
      const terlarang = KUNCI_TERLARANG.find((k) => k in d)
      if (terlarang) {
        throw new Error(
          `“${nama}”: "${terlarang}" tidak boleh ada di berkas ini. Kunci API diisi lewat Fungu (Pengaturan), bukan lewat berkas`
        )
      }

      const ada = ops.daftar().find((p) => p.nama === nama)
      if (d.hapus === true) {
        if (ada) {
          ops.hapus(ada.id)
          hasil.dihapus.push(nama)
        }
        return
      }

      if (!ada) {
        const baru = masukProvider({ ...d, nama, kunci: undefined, model: d.model ?? [] })
        ops.buat({ ...baru, aktif: d.aktif === 0 ? 0 : 1 })
        hasil.dibuat.push(nama)
        return
      }

      if (d.jenis !== undefined && d.jenis !== ada.jenis) {
        throw new Error(`“${nama}”: "jenis" tidak bisa diubah (buat provider baru kalau perlu)`)
      }
      // Lewat pemeriksa yang sama dengan UI; yang dipakai hanya kolom yang benar-benar berbeda.
      const baru = masukProvider({
        nama,
        jenis: ada.jenis,
        base_url: d.base_url === undefined ? ada.base_url : d.base_url,
        model_default: d.model_default === undefined ? ada.model_default : d.model_default,
        model: d.model === undefined ? modelSekarang(ada) : bacaModel(d.model)
      })
      const ubah: ProviderUbah = {}
      if (baru.base_url !== ada.base_url) ubah.base_url = baru.base_url
      if (baru.model_default !== ada.model_default) ubah.model_default = baru.model_default
      if (!SAMA(baru.model, modelSekarang(ada))) ubah.model = baru.model
      if (d.aktif !== undefined) {
        if (d.aktif !== 0 && d.aktif !== 1) throw new Error(`“${nama}”: "aktif" harus 0 atau 1`)
        if (d.aktif !== ada.aktif) ubah.aktif = d.aktif
      }
      if (Object.keys(ubah).length > 0) {
        ops.ubah(ada.id, ubah)
        hasil.diubah.push(nama)
      }
    } catch (e) {
      hasil.galat.push(`${label}: ${(e as Error).message}`)
    }
  })
  return hasil
}
