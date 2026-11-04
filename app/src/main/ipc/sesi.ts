import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { Provider, SesiUbah } from '@shared/tipe'
import { GiliranBerjalanError } from '../agent/pengelola-sesi'
import { pengelolaSesi } from '../agent/pengelola-tunggal'
import { daftarModel } from '../db/model-repo'
import { ambilProvider, daftarProvider } from '../db/provider-repo'
import * as repo from '../db/sesi-repo'
import { idValid, objekValid, teksValid } from './validasi'

const STATUS = ['jalan', 'butuh_kamu', 'nunggu', 'beres', 'kendala'] as const

/** Batas panjang satu pesan dari panel chat. */
const BATAS_PESAN = 20_000

export function daftarkanIpcSesi(): void {
  ipcMain.handle(
    KANAL.sesiAmbil,
    (_e, nodeId: unknown) => repo.ambilSesi(idValid(nodeId, 'node_id')) ?? null
  )
  ipcMain.handle(KANAL.sesiDaftar, () => repo.daftarSesi())
  ipcMain.handle(KANAL.sesiUbah, (_e, nodeId: unknown, ubah: unknown) =>
    repo.ubahSesi(idValid(nodeId, 'node_id'), ubahSesi(objekValid(ubah, 'ubah')))
  )
  ipcMain.handle(KANAL.sesiKirim, (_e, minta: unknown) => kirim(objekValid(minta, 'pesan')))
  ipcMain.handle(KANAL.sesiHentikan, (_e, nodeId: unknown) =>
    pengelolaSesi.hentikan(idValid(nodeId, 'node_id'))
  )
}

/**
 * Kirim pesan user: pastikan sesinya ada dan sumbernya jelas, lalu serahkan ke pengelola.
 * Pesan user disimpan oleh adapter (supaya urutannya sama untuk semua provider).
 */
function kirim(d: Record<string, unknown>): void {
  const nodeId = idValid(d.node_id, 'node_id')
  const teks = teksValid(d.teks, 'pesan', BATAS_PESAN)
  const providerId = d.provider_id === undefined ? undefined : idValid(d.provider_id, 'provider_id')
  const model =
    typeof d.model === 'string' && d.model.trim() !== '' ? teksValid(d.model, 'model', 120) : null

  const provider = pilihProvider(nodeId, providerId)
  const tersambung = pilihModel(provider, model)
  const ada = repo.ambilSesi(nodeId)

  if (!ada) {
    repo.buatSesi({ node_id: nodeId, provider_id: provider.id, model: tersambung })
  } else if (ada.provider_id !== provider.id || (ada.model ?? null) !== tersambung) {
    // Ganti sumber = percakapan lama tidak bisa dilanjutkan di engine yang baru.
    repo.ubahSesi(nodeId, {
      provider_id: provider.id,
      model: tersambung,
      engine_session_id: null
    })
  }

  try {
    pengelolaSesi.kirim(nodeId, teks)
  } catch (galat) {
    if (galat instanceof GiliranBerjalanError) throw new Error(galat.message, { cause: galat })
    throw galat
  }
}

/**
 * Provider untuk chat ini: yang dipilih user, provider sesi yang sudah ada, atau provider
 * tersambung pertama. Provider yang diputuskan tidak dipakai untuk chat baru.
 */
function pilihProvider(nodeId: number, providerId: number | undefined): Provider {
  if (providerId !== undefined) {
    const dipilih = ambilProvider(providerId)
    if (!dipilih) throw new Error('Provider itu tidak ada.')
    return dipilih
  }
  const sesi = repo.ambilSesi(nodeId)
  if (sesi) {
    const milikSesi = ambilProvider(sesi.provider_id)
    if (milikSesi) return milikSesi
  }
  const tersambung = daftarProvider().filter((p) => p.aktif === 1)
  if (tersambung.length === 0) {
    throw new Error('Belum ada sumber AI yang tersambung. Buka ⚙️ Sumber AI dulu.')
  }
  return tersambung[0]
}

/** Model yang dipakai: pilihan user, `model_default` provider, atau model pertama provider custom. */
function pilihModel(provider: Provider, diminta: string | null): string | null {
  if (diminta !== null) return diminta
  if (provider.model_default) return provider.model_default
  if (provider.jenis === 'openai_compat') {
    const model = daftarModel(provider.id)[0]
    if (model) return model.nama
  }
  return null
}

/**
 * Kolom sesi yang boleh diubah UI. Ganti provider lewat sini juga mengosongkan
 * `engine_session_id`: percakapan engine lama tidak bisa dilanjutkan di engine baru.
 */
function ubahSesi(d: Record<string, unknown>): SesiUbah {
  const hasil: SesiUbah = {}
  if (typeof d.status === 'string' && (STATUS as readonly string[]).includes(d.status)) {
    hasil.status = d.status as SesiUbah['status']
  }
  if (typeof d.ringkasan === 'string' || d.ringkasan === null) hasil.ringkasan = d.ringkasan
  if (typeof d.model === 'string' || d.model === null) hasil.model = d.model
  if (d.provider_id !== undefined) {
    hasil.provider_id = idValid(d.provider_id, 'provider_id')
    hasil.engine_session_id = null
  }
  return hasil
}
