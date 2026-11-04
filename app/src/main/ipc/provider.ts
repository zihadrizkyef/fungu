import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type {
  EffortModel,
  JenisProvider,
  ModelMasuk,
  Provider,
  ProviderBaru,
  ProviderTampil,
  ProviderUbah
} from '@shared/tipe'
import { EFFORT_MODEL } from '@shared/tipe'
import * as repo from '../db/provider-repo'
import { daftarModel, gantiModel } from '../db/model-repo'
import { simpananKunci } from '../rahasia'
import { adaKunci, hapusKunci, refProvider, simpanKunci } from '../rahasia/simpanan'
import { idValid, objekValid, teksValid } from './validasi'

const JENIS: readonly JenisProvider[] = [
  'cli_claude',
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

export function daftarkanIpcProvider(): void {
  ipcMain.handle(KANAL.providerDaftar, () => daftarTampil())
  ipcMain.handle(KANAL.providerHapus, (_e, id: unknown) => hapusProvider(idValid(id)))
  ipcMain.handle(KANAL.providerBuat, (_e, data: unknown) =>
    buatProvider(masukProvider(objekValid(data, 'provider')))
  )
  ipcMain.handle(KANAL.providerUbah, (_e, id: unknown, ubah: unknown) =>
    ubahProvider(idValid(id), masukUbah(objekValid(ubah, 'ubah')))
  )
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
    const effort = d.effort === undefined ? 'sedang' : d.effort
    if (typeof effort !== 'string' || !EFFORT_MODEL.includes(effort as EffortModel)) {
      throw new Error(`effort model “${nama}” harus salah satu: ${EFFORT_MODEL.join(', ')}`)
    }
    return {
      nama,
      konteks: tokenAtauNull(d.konteks, `konteks model “${nama}”`),
      keluaran: tokenAtauNull(d.keluaran, `keluaran model “${nama}”`),
      effort: effort as EffortModel
    }
  })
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
