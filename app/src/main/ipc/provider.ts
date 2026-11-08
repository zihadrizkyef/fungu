import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type {
  HasilUjiProvider,
  Provider,
  ProviderBaru,
  ProviderTampil,
  ProviderUbah
} from '@shared/tipe'
import { daftarModelClaude } from '../agent/claude/daftar-model'
import { ujiProvider } from '../agent/claude/uji-provider'
import * as repo from '../db/provider-repo'
import { daftarModel, gantiModel } from '../db/model-repo'
import { segarkanBerkasProvider } from '../provider-berkas/pantau'
import { simpananKunci } from '../rahasia'
import { adaKunci, bacaKunci, hapusKunci, refProvider, simpanKunci } from '../rahasia/simpanan'
import { masukProvider, masukUbah } from './provider-masukan'
import { idValid, objekValid } from './validasi'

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
  // Setelah UI mengubah provider, `providers.json` ditulis ulang supaya agent luar melihat keadaan terbaru (T-109).
  ipcMain.handle(KANAL.providerHapus, (_e, id: unknown) => {
    hapusProvider(idValid(id))
    segarkanBerkasProvider()
  })
  ipcMain.handle(KANAL.providerBuat, (_e, data: unknown) => {
    const hasil = buatProvider(masukProvider(objekValid(data, 'provider')))
    segarkanBerkasProvider()
    return hasil
  })
  ipcMain.handle(KANAL.providerUbah, (_e, id: unknown, ubah: unknown) => {
    const hasil = ubahProvider(idValid(id), masukUbah(objekValid(ubah, 'ubah')))
    segarkanBerkasProvider()
    return hasil
  })
  ipcMain.handle(KANAL.providerTes, (_e, id: unknown) => tesProvider(idValid(id)))
  ipcMain.handle(KANAL.providerModelClaude, () => daftarModelClaude())
}
