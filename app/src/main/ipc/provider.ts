import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type {
  HasilUjiProvider,
  JenisProvider,
  ModelMasuk,
  Provider,
  ProviderBaru,
  ProviderTampil,
  ProviderUbah
} from '@shared/tipe'
import { daftarModelClaude } from '../agent/claude/daftar-model'
import { ujiProvider } from '../agent/claude/uji-provider'
import * as repo from '../db/provider-repo'
import { daftarModel, gantiModel } from '../db/model-repo'
import { simpananKunci } from '../rahasia'
import { adaKunci, bacaKunci, hapusKunci, refProvider, simpanKunci } from '../rahasia/simpanan'
import { idValid, objekValid, teksValid } from './validasi'

const JENIS: readonly JenisProvider[] = [
  'cli_claude',
  'cli_claude_custom',
  'cli_opencode',
  'cli_commandcode',
  'openai_compat'
]

/** Provider untuk UI: kunci asli tidak pernah ikut, hanya tanda ada/tidaknya. */
export function providerTampil(p: Provider): ProviderTampil {
  const ada = p.ref_kunci ? adaKunci(simpananKunci(), p.ref_kunci) : false
  return { ...p, ada_kunci: ada, model: daftarModel(p.id) }
}

export function daftarTampil(): ProviderTampil[] {
  return repo.daftarProvider().map(providerTampil)
}

export function buatProvider(data: ProviderBaru): ProviderTampil {
  const kunci = data.kunci ?? null
  const baru = repo.buatProvider(data, null)
  if (data.model && data.model.length > 0) gantiModel(baru.id, data.model)
  if (kunci === null || kunci === '') return providerTampil(baru)
  const ref = refProvider(baru.id)
  simpanKunci(simpananKunci(), ref, kunci)
  return providerTampil(repo.ubahProvider(baru.id, { ref_kunci: ref }))
}

/** Ubah provider. `kunci` tidak dikirim = kuncinya jangan disentuh (lihat `ProviderUbah`). */
export function ubahProvider(id: number, ubah: ProviderUbah): ProviderTampil {
  const sekarang = repo.ambilProvider(id)
  if (!sekarang) throw new Error('Provider tidak ada')
  const kolom: ProviderUbah & { ref_kunci?: string | null } = {}
  if (ubah.nama !== undefined) kolom.nama = ubah.nama
  if (ubah.base_url !== undefined) kolom.base_url = ubah.base_url
  if (ubah.model_default !== undefined) kolom.model_default = ubah.model_default
  if (ubah.aktif !== undefined) kolom.aktif = ubah.aktif

  if (ubah.kunci !== undefined) {
    const ref = sekarang.ref_kunci ?? refProvider(id)
    if (ubah.kunci === null) {
      hapusKunci(simpananKunci(), ref)
      kolom.ref_kunci = null
    } else {
      simpanKunci(simpananKunci(), ref, ubah.kunci)
      kolom.ref_kunci = ref
    }
  }
  const hasil = repo.ubahProvider(id, kolom)
  if (ubah.model !== undefined) gantiModel(id, ubah.model)
  return providerTampil(hasil)
}

/** Hapus provider beserta kuncinya; provider yang masih dipakai chat ditolak. */
export function hapusProvider(id: number): void {
  const sekarang = repo.ambilProvider(id)
  if (!sekarang) return
  const dipakai = repo.jumlahSesiProvider(id)
  if (dipakai > 0) throw new Error(`Provider ini dipakai ${dipakai} chat, pindahkan dulu chat-nya.`)
  if (sekarang.ref_kunci) hapusKunci(simpananKunci(), sekarang.ref_kunci)
  repo.hapusProvider(id)
}

/**
 * Uji satu provider custom lewat Claude CLI (T-076): satu permintaan yang wajib memakai alat
 * `Read`. Hasilnya memberi tahu apakah gateway meneruskan `tools` atau membuangnya.
 * Memakai pengaturan yang **tersimpan**, karena kunci hanya ada di simpanan terenkripsi.
 */
export async function tesProvider(id: number): Promise<HasilUjiProvider> {
  const p = repo.ambilProvider(id)
  if (!p) throw new Error('Provider tidak ada')
  if (p.jenis !== 'cli_claude_custom') {
    throw new Error('Tes alat hanya berlaku untuk provider yang dijalankan lewat Claude CLI.')
  }
  if (!p.base_url) throw new Error(`Base URL “${p.nama}” belum diisi.`)
  const model = p.model_default ?? daftarModel(p.id)[0]?.nama ?? null
  if (!model) throw new Error(`Provider “${p.nama}” belum punya model.`)
  const kunci = p.ref_kunci ? bacaKunci(simpananKunci(), p.ref_kunci) : null
  if (!kunci) throw new Error(`Kunci API “${p.nama}” belum diisi.`)
  return ujiProvider({
    baseUrl: p.base_url,
    kunci,
    model,
    konteks: daftarModel(p.id).find((m) => m.nama === model)?.konteks ?? null
  })
}

export function daftarkanIpcProvider(): void {
  ipcMain.handle(KANAL.providerDaftar, () => daftarTampil())
  ipcMain.handle(KANAL.providerHapus, (_e, id: unknown) => hapusProvider(idValid(id)))
  ipcMain.handle(KANAL.providerBuat, (_e, data: unknown) =>
    buatProvider(masukProvider(objekValid(data, 'provider')))
  )
  ipcMain.handle(KANAL.providerUbah, (_e, id: unknown, ubah: unknown) =>
    ubahProvider(idValid(id), masukUbah(objekValid(ubah, 'ubah')))
  )
  ipcMain.handle(KANAL.providerTes, (_e, id: unknown) => tesProvider(idValid(id)))
  ipcMain.handle(KANAL.providerModelClaude, () => daftarModelClaude())
}

/** Masukan provider baru: nama wajib, jenis salah satu, sisanya pilihan. */
function masukProvider(d: Record<string, unknown>): ProviderBaru {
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

function masukUbah(d: Record<string, unknown>): ProviderUbah {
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
function bacaModel(nilai: unknown): ModelMasuk[] {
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
