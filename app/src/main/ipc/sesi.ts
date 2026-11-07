import fs from 'node:fs'
import path from 'node:path'
import { app, ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { Provider, SesiUbah } from '@shared/tipe'
import { MODE_IZIN_SESI, type ModeIzinSesi } from '../agent/claude/izin-claude'
import { GiliranBerjalanError } from '../agent/pengelola-sesi'
import { pengelolaSesi } from '../agent/pengelola-tunggal'
import { daftarModel } from '../db/model-repo'
import { folderEfektif, simpanSumberTerakhir } from '../db/node-repo'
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
    ubahSesiIpc(idValid(nodeId, 'node_id'), ubahSesi(objekValid(ubah, 'ubah')))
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
async function kirim(d: Record<string, unknown>): Promise<void> {
  const nodeId = idValid(d.node_id, 'node_id')
  const teks = teksValid(d.teks, 'pesan', BATAS_PESAN)
  const providerId = d.provider_id === undefined ? undefined : idValid(d.provider_id, 'provider_id')
  const model =
    typeof d.model === 'string' && d.model.trim() !== '' ? teksValid(d.model, 'model', 120) : null
  // undefined = pertahankan effort sesi; teks kosong / null = kembali ke bawaan model.
  const effortDiminta =
    d.effort === undefined
      ? undefined
      : typeof d.effort === 'string' && d.effort.trim() !== ''
        ? teksValid(d.effort, 'effort', 24)
        : null

  const provider = pilihProvider(nodeId, providerId)
  const ada = repo.ambilSesi(nodeId)
  // Model kosong pada chat yang sudah punya sesi di provider sama = tidak ganti (CLI mencatat model aslinya).
  const tersambung =
    model ?? (ada?.provider_id === provider.id ? ada.model : pilihModel(provider, null))
  const effort = effortDiminta === undefined ? (ada?.effort ?? null) : effortDiminta

  if (!ada) {
    repo.buatSesi({ node_id: nodeId, provider_id: provider.id, model: tersambung, effort })
  } else {
    const providerBerubah = ada.provider_id !== provider.id
    const modelBerubah = (ada.model ?? null) !== tersambung
    const effortBerubah = (ada.effort ?? null) !== effort
    if (providerBerubah || modelBerubah || effortBerubah) {
      // Ganti sumber = percakapan lama tidak bisa dilanjutkan di engine yang baru.
      // Claude (langganan maupun provider custom lewat CLI) boleh ganti model di tengah jalan
      // lewat --resume, jadi percakapannya dipertahankan.
      const lewatCliClaude =
        provider.jenis === 'cli_claude' || provider.jenis === 'cli_claude_custom'
      const putusKonteks = providerBerubah || (modelBerubah && !lewatCliClaude)
      repo.ubahSesi(nodeId, {
        provider_id: provider.id,
        model: tersambung,
        effort,
        ...(putusKonteks ? { engine_session_id: null } : {})
      })
      // Proses yang masih hidup memakai pilihan lama: hentikan supaya pesan ini jalan dengan yang baru.
      if (pengelolaSesi.sedangJalan(nodeId)) await pengelolaSesi.hentikan(nodeId)
    }
  }

  // Pilihan ini jadi bawaan chat baru di grup yang sama.
  simpanSumberTerakhir(nodeId, { provider_id: provider.id, model: tersambung, effort })

  try {
    if (folderEfektif(nodeId) === null) {
      // Tanpa folder kerja: loop `openai_compat` menolak alat (K-20); agent CLI diobrolkan di folder netral.
      await pengelolaSesi.kirim(
        nodeId,
        teks,
        provider.jenis === 'openai_compat' ? {} : { folderKerja: folderNgobrol() }
      )
    } else {
      await pengelolaSesi.kirimDiFolderKerja(nodeId, teks)
    }
  } catch (galat) {
    if (galat instanceof GiliranBerjalanError) throw new Error(galat.message, { cause: galat })
    throw galat
  }
}

/** Folder netral untuk chat tanpa folder kerja, supaya agent tidak berjalan di folder instalasi Fungu. */
function folderNgobrol(): string {
  const folder = path.join(app.getPath('userData'), 'ngobrol')
  fs.mkdirSync(folder, { recursive: true })
  return folder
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
  if (provider.jenis === 'openai_compat' || provider.jenis === 'cli_claude_custom') {
    const model = daftarModel(provider.id)[0]
    if (model) return model.nama
  }
  return null
}

/** Simpan perubahan sesi; mode izin baru juga diteruskan ke proses Claude yang sedang hidup (T-102). */
function ubahSesiIpc(nodeId: number, ubah: SesiUbah): ReturnType<typeof repo.ubahSesi> {
  const hasil = repo.ubahSesi(nodeId, ubah)
  if (ubah.mode_izin !== undefined) {
    pengelolaSesi.ubahModeIzin(nodeId, ubah.mode_izin as ModeIzinSesi)
  }
  return hasil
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
  if (typeof d.effort === 'string' || d.effort === null) hasil.effort = d.effort
  if (
    typeof d.mode_izin === 'string' &&
    (MODE_IZIN_SESI as readonly string[]).includes(d.mode_izin)
  ) {
    hasil.mode_izin = d.mode_izin
  }
  if (d.provider_id !== undefined) {
    hasil.provider_id = idValid(d.provider_id, 'provider_id')
    hasil.engine_session_id = null
  }
  return hasil
}
