import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { BATAS_GESER, BATAS_UKURAN } from '@shared/konstanta'
import { TAB_DAFTAR_CHAT, type NodeBaru, type NodeUbah } from '@shared/tipe'
import { MODE_IZIN_SESI } from '../agent/claude/izin-claude'
import { cariNode } from '../db/cari-repo'
import * as repo from '../db/node-repo'
import { ambilSesi } from '../db/sesi-repo'
import { idAtauNull, idValid, bolehSalahSatu, objekValid, teksValid } from './validasi'

const JENIS = ['grup', 'chat'] as const

export function daftarkanIpcNode(): void {
  ipcMain.handle(KANAL.nodePohon, (_e, opsi: unknown) => {
    const o = opsi === undefined ? {} : objekValid(opsi, 'opsi')
    return repo.ambilPohon({ termasukArsip: o.termasukArsip === true })
  })

  ipcMain.handle(KANAL.nodeAmbil, (_e, id: unknown) => repo.ambilNode(idValid(id)) ?? null)

  ipcMain.handle(KANAL.nodeBuat, (_e, data: unknown) => {
    const d = objekValid(data, 'data')
    const baru: NodeBaru = {
      parent_id: idAtauNull(d.parent_id, 'parent_id'),
      jenis: bolehSalahSatu(d.jenis, JENIS, 'jenis'),
      nama: teksValid(d.nama, 'nama', 200),
      ikon: typeof d.ikon === 'string' ? d.ikon : null,
      warna: typeof d.warna === 'string' ? d.warna : null,
      folder_kerja: typeof d.folder_kerja === 'string' ? d.folder_kerja : null
    }
    // Chat wajib punya induk (T-090): tidak boleh lahir sendirian di akar kanvas.
    if (baru.jenis === 'chat' && baru.parent_id === null) {
      throw new Error('Chat harus dibuat di dalam sebuah node.')
    }
    return repo.buatNode(baru)
  })

  ipcMain.handle(KANAL.nodeUbah, (_e, id: unknown, ubah: unknown) => {
    const nodeId = idValid(id)
    const perubahan = ubahNode(objekValid(ubah, 'ubah'))
    if (perubahan.folder_kerja !== undefined) pastikanFolderBolehDiubah(nodeId, perubahan)
    return repo.ubahNode(nodeId, perubahan)
  })

  /** Node kosong → chat (T-073). Arah baliknya memang tidak ada. */
  ipcMain.handle(KANAL.nodeJadikanChat, (_e, id: unknown) => repo.jadikanChat(idValid(id)))

  ipcMain.handle(KANAL.nodeSumberTerakhir, (_e, id: unknown) =>
    repo.ambilSumberTerakhir(idValid(id))
  )

  /** Mode izin yang diwarisi dari grup di atasnya (T-104). */
  ipcMain.handle(KANAL.nodeModeIzin, (_e, id: unknown) => repo.ambilModeIzinTerakhir(idValid(id)))

  /** Simpan mode izin sebagai bawaan grup induk, supaya chat baru di bawahnya ikut (T-104). */
  ipcMain.handle(KANAL.nodeModeIzinSimpan, (_e, id: unknown, mode: unknown) => {
    const nilai = teksValid(mode, 'mode izin', 32)
    if (!(MODE_IZIN_SESI as readonly string[]).includes(nilai)) {
      throw new Error(`Mode izin “${nilai}” tidak dikenal.`)
    }
    repo.simpanModeIzinTerakhir(idValid(id), nilai)
    return null
  })

  ipcMain.handle(KANAL.nodePindah, (_e, id: unknown, parentId: unknown) =>
    repo.pindahNode(idValid(id), idAtauNull(parentId, 'parent_id'))
  )

  ipcMain.handle(KANAL.nodeArsip, (_e, id: unknown, diarsip: unknown) =>
    repo.arsipNode(idValid(id), diarsip !== false)
  )

  ipcMain.handle(KANAL.nodePulihkan, (_e, id: unknown) => repo.pulihkanDariArsip(idValid(id)))

  ipcMain.handle(KANAL.nodeHapus, (_e, id: unknown) => {
    repo.hapusNode(idValid(id))
  })

  ipcMain.handle(KANAL.nodeStatusGrup, (_e, id: unknown) => repo.statusGrup(idValid(id)))

  ipcMain.handle(KANAL.nodeCari, (_e, minta: unknown) => {
    const m = objekValid(minta, 'minta')
    if (typeof m.teks !== 'string') throw new Error('teks harus berupa teks')
    const batas = typeof m.batas === 'number' && Number.isFinite(m.batas) ? m.batas : undefined
    return cariNode({ teks: m.teks, batas })
  })

  ipcMain.handle(KANAL.nodeDaftarChat, (_e, minta: unknown) => {
    const m = objekValid(minta, 'minta')
    const saring = m.saring === undefined || m.saring === null ? '' : m.saring
    if (typeof saring !== 'string' || saring.length > 200)
      throw new Error('saring harus teks (maks 200)')
    const halaman = m.halaman === undefined ? 1 : idValid(m.halaman, 'halaman')
    return repo.daftarChatGrup({
      grup_id: idValid(m.grup_id, 'grup_id'),
      tab: bolehSalahSatu(m.tab, TAB_DAFTAR_CHAT, 'tab'),
      saring,
      halaman
    })
  })
}

/** Chat yang sudah punya sesi tidak boleh pindah folder kerja (K-53); nilai yang sama tidak dihitung. */
function pastikanFolderBolehDiubah(id: number, ubah: NodeUbah): void {
  const node = repo.ambilNode(id)
  if (node?.jenis !== 'chat' || node.folder_kerja === ubah.folder_kerja) return
  // Chat yang berjalan tanpa folder boleh diberi folder pertama kali; yang sudah punya, terkunci.
  if (ambilSesi(id) && repo.folderEfektif(id) !== null) {
    throw new Error('Folder kerja chat ini dikunci karena chat sudah berjalan.')
  }
}

/** Ambil hanya kolom yang boleh diubah; nilai asing dibuang. */
function ubahNode(d: Record<string, unknown>): NodeUbah {
  const hasil: NodeUbah = {}
  if (typeof d.nama === 'string') hasil.nama = teksValid(d.nama, 'nama', 200)
  if (typeof d.ikon === 'string' || d.ikon === null) hasil.ikon = d.ikon
  if (typeof d.warna === 'string' || d.warna === null) hasil.warna = d.warna
  if (typeof d.folder_kerja === 'string' || d.folder_kerja === null) {
    hasil.folder_kerja = d.folder_kerja
  }
  for (const kunci of ['bintang', 'dilipat'] as const) {
    const nilai = d[kunci]
    if (typeof nilai === 'boolean') hasil[kunci] = nilai ? 1 : 0
    else if (nilai === 0 || nilai === 1) hasil[kunci] = nilai
  }
  if (typeof d.urutan === 'number' && Number.isFinite(d.urutan)) hasil.urutan = d.urutan
  // Offset seret: angka terbatas supaya node tidak bisa dilempar ke tak hingga.
  for (const kunci of ['geser_x', 'geser_y'] as const) {
    const nilai = d[kunci]
    if (nilai === undefined) continue
    if (typeof nilai !== 'number' || !Number.isFinite(nilai) || Math.abs(nilai) > BATAS_GESER) {
      throw new Error(`${kunci} harus angka antara -${BATAS_GESER} dan ${BATAS_GESER}`)
    }
    hasil[kunci] = nilai
  }
  // Ukuran kartu (T-092): bilangan bulat dalam batas wajar, atau null = kembali ke bawaan.
  for (const [kunci, min] of [
    ['lebar', 160],
    ['tinggi', 40]
  ] as const) {
    const nilai = d[kunci]
    if (nilai === undefined) continue
    if (nilai === null) hasil[kunci] = null
    else if (
      typeof nilai !== 'number' ||
      !Number.isInteger(nilai) ||
      nilai < min ||
      nilai > BATAS_UKURAN
    ) {
      throw new Error(`${kunci} harus bilangan bulat antara ${min} dan ${BATAS_UKURAN}`)
    } else hasil[kunci] = nilai
  }
  if (typeof d.diarsip === 'string' || d.diarsip === null) hasil.diarsip = d.diarsip
  return hasil
}
