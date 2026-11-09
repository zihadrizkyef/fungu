import fs from 'node:fs'
import path from 'node:path'
import { app, ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type {
  EventChat,
  HasilBacaLampiran,
  HasilUrungkan,
  Provider,
  SesiUbah
} from '@shared/tipe'
import { BATAS_LAMPIRAN_BYTES } from '@shared/lampiran'
import { MODE_IZIN_SESI, type ModeIzinSesi } from '../agent/claude/izin-claude'
import {
  bacaDaftarLampiran,
  LampiranError,
  simpanLampiran,
  susunPesanLampiran
} from '../agent/lampiran'
import { GiliranBerjalanError } from '../agent/pengelola-sesi'
import { pulihkanBerkas } from '../agent/checkpoint'
import { checkpointSesi, pengelolaSesi } from '../agent/pengelola-tunggal'
import { daftarModel } from '../db/model-repo'
import { tambahEvent } from '../db/event-repo'
import {
  ambilModeIzinTerakhir,
  ambilNode,
  folderEfektif,
  simpanModeIzinTerakhir,
  simpanSumberTerakhir,
  ubahNode
} from '../db/node-repo'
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
  // Urungkan giliran (B22): pulihkan isi berkas dari checkpoint saat giliran itu mulai.
  ipcMain.handle(KANAL.sesiUrungkan, (_e, nodeId: unknown) =>
    urungkanGiliran(idValid(nodeId, 'node_id'))
  )
  ipcMain.handle(KANAL.sesiCatat, (_e, nodeId: unknown, catatan: unknown) =>
    catatSesi(idValid(nodeId, 'node_id'), objekValid(catatan, 'catatan'))
  )
  // Pratinjau lampiran terkirim di balon user (T-162). Hanya berkas di folder lampiran
  // milik data Fungu yang boleh dibaca; path lain ditolak supaya renderer tidak bisa
  // memakai jalur ini untuk mengintip berkas sembarangan.
  ipcMain.handle(KANAL.lampiranBaca, (_e, jalur: unknown) => bacaLampiranTersimpan(jalur))
}

/** Batas ukuran berkas lampiran yang mau dibaca untuk pratinjau; sama seperti saat dikirim. */
const BATAS_BACA_LAMPIRAN = BATAS_LAMPIRAN_BYTES

/** Baca isi satu lampiran terkirim sebagai base64; galatnya ramah untuk panel chat. */
function bacaLampiranTersimpan(nilai: unknown): HasilBacaLampiran {
  if (typeof nilai !== 'string' || nilai.trim() === '') {
    throw new LampiranError('Jalur lampirannya kosong.')
  }
  const target = path.resolve(nilai.trim())
  const akar = path.resolve(app.getPath('userData'), 'lampiran') + path.sep
  if (!target.startsWith(akar)) {
    throw new LampiranError('Lampiran ini tidak ada di folder data Fungu, jadi tidak dibaca.')
  }
  let isi: Buffer
  try {
    isi = fs.readFileSync(target)
  } catch {
    throw new LampiranError('Berkas lampirannya tidak ditemukan.')
  }
  if (isi.length > BATAS_BACA_LAMPIRAN) {
    throw new LampiranError('Berkas lampirannya terlalu besar untuk dipratinjau.')
  }
  return { data: isi.toString('base64'), ukuran: isi.length }
}

/**
 * Catatan Fungu sendiri di riwayat percakapan, mis. "model diganti dari X ke Y" (T-131, A43).
 * Ditulis sebagai event `sistem` biasa, jadi ikut terbaca lagi saat chat dibuka. Catatan ini
 * **tidak pernah** dikirim ke agent: adapter hanya mengirim pesan dari user.
 */
function catatSesi(nodeId: number, data: Record<string, unknown>): EventChat | null {
  if (repo.ambilSesi(nodeId) === null) return null
  if (data.jenis !== 'ganti_model') throw new Error('Jenis catatan tidak dikenal.')
  const label = (nilai: unknown): string | null => {
    if (typeof nilai !== 'string') return null
    const bersih = nilai.trim()
    return bersih === '' ? null : bersih.slice(0, 120)
  }
  const nilaiDari = label(data.nilai_dari)
  const nilaiKe = label(data.nilai_ke)
  const ke = label(data.ke) ?? nilaiKe
  if (ke === null) throw new Error('Catatan ganti model butuh model tujuan.')
  return tambahEvent({
    node_id: nodeId,
    jenis: 'sistem',
    isi: JSON.stringify({
      subtype: 'ganti_model',
      dari: label(data.dari),
      ke,
      nilai_dari: nilaiDari,
      nilai_ke: nilaiKe
    })
  })
}

/**
 * Kirim pesan user: pastikan sesinya ada dan sumbernya jelas, lalu serahkan ke pengelola.
 * Pesan user disimpan oleh adapter (supaya urutannya sama untuk semua provider).
 */
async function kirim(d: Record<string, unknown>): Promise<void> {
  const nodeId = idValid(d.node_id, 'node_id')
  // Lampiran diperiksa dulu: bentuk, jumlah, dan ukuran sebelum ada yang ditulis ke disk.
  const lampiran = bacaDaftarLampiran(d.lampiran)
  const teks = teksPesan(d.teks, lampiran.length > 0)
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
  // Folder kerja dikunci begitu chat berjalan (K-53): warisan grup disalin jadi milik chat,
  // jadi mengubah folder grup tidak memindahkan chat yang sudah punya sesi.
  const folderChat = folderEfektif(nodeId)
  if (folderChat !== null && ambilNode(nodeId)?.folder_kerja == null) {
    ubahNode(nodeId, { folder_kerja: folderChat })
  }
  // Model kosong pada chat yang sudah punya sesi di provider sama = tidak ganti (CLI mencatat model aslinya).
  const tersambung =
    model ?? (ada?.provider_id === provider.id ? ada.model : pilihModel(provider, null))
  const effort = effortDiminta === undefined ? (ada?.effort ?? null) : effortDiminta

  if (!ada) {
    // Chat baru mewarisi mode izin yang terakhir dipakai di grup induknya (T-104).
    repo.buatSesi({
      node_id: nodeId,
      provider_id: provider.id,
      model: tersambung,
      effort,
      mode_izin: ambilModeIzinTerakhir(nodeId) ?? 'tanya_dulu'
    })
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

  // Lampiran disimpan di folder data Fungu (bukan folder kerja user), lalu ikut ke pesan.
  const siap = lampiran.length > 0 ? simpanLampiran(folderLampiran(nodeId), lampiran) : []
  const lewatCliClaude = provider.jenis === 'cli_claude' || provider.jenis === 'cli_claude_custom'
  const pesan = susunPesanLampiran(teks, siap, { kirimGambar: lewatCliClaude })
  const sisa = {
    gambar: pesan.gambar,
    lampiran: siap.map((s) => s.meta),
    teksTampil: teks
  }

  try {
    if (folderEfektif(nodeId) === null) {
      // Tanpa folder kerja: loop `openai_compat` menolak alat (K-20); agent CLI diobrolkan di folder netral.
      await pengelolaSesi.kirim(
        nodeId,
        pesan.teks,
        provider.jenis === 'openai_compat' ? sisa : { ...sisa, folderKerja: folderNgobrol() }
      )
    } else {
      await pengelolaSesi.kirimDiFolderKerja(nodeId, pesan.teks, sisa)
    }
  } catch (galat) {
    if (galat instanceof GiliranBerjalanError) throw new Error(galat.message, { cause: galat })
    throw galat
  }
}

/** Folder tempat lampiran chat ini disimpan, di data Fungu (T-103). */
function folderLampiran(nodeId: number): string {
  return path.join(app.getPath('userData'), 'lampiran', String(nodeId))
}

/**
 * Urungkan perubahan berkas giliran terakhir (B22): tulis ulang isi berkas dari snapshot
 * yang diambil saat giliran mulai. Aturan aman:
 * - agent yang masih jalan menolak diurungkan (berkasnya bisa berubah lagi di tengah jalan);
 * - hanya berkas yang ada di snapshot yang dipulihkan — berkas baru buatan agent dibiarkan;
 * - snapshot habis dipakai, jadi satu giliran hanya bisa diurungkan sekali.
 * Catatan "urungkan" ditulis ke riwayat supaya kejadian ini ikut terbaca lagi.
 */
async function urungkanGiliran(nodeId: number): Promise<HasilUrungkan> {
  if (pengelolaSesi.sedangJalan(nodeId)) {
    throw new Error('Agent masih menjawab. Tunggu giliran ini selesai dulu, ya.')
  }
  const cp = checkpointSesi.ambil(nodeId)
  if (!cp) {
    throw new Error(
      'Tidak ada checkpoint untuk giliran ini. Urungkan hanya tersedia untuk giliran terakhir yang punya folder kerja.'
    )
  }
  const dipulihkan = await pulihkanBerkas(cp.folderKerja, cp.berkas)
  checkpointSesi.hapus(nodeId)
  if (dipulihkan.length > 0) {
    tambahEvent({
      node_id: nodeId,
      jenis: 'sistem',
      isi: JSON.stringify({ subtype: 'urungkan_giliran', jumlah: dipulihkan.length })
    })
  }
  return { jumlah: dipulihkan.length, berkas: dipulihkan }
}

/** Teks pesan: boleh kosong asal ada lampiran yang ikut terkirim. */
function teksPesan(nilai: unknown, adaLampiran: boolean): string {
  if (adaLampiran && (nilai === undefined || nilai === null)) return ''
  if (adaLampiran && typeof nilai === 'string' && nilai.trim() === '') return ''
  return teksValid(nilai, 'pesan', BATAS_PESAN)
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
    // Jadi bawaan chat baru di grup induknya (T-104). Chat lama tidak berubah.
    simpanModeIzinTerakhir(nodeId, ubah.mode_izin)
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
