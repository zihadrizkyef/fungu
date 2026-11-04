import { contextBridge, ipcRenderer } from 'electron'
import { NAMA_APP } from '@shared/konstanta'
import { KANAL } from '@shared/ipc'
import type { ApiFungu } from '@shared/ipc'
import type { NodeBaru, NodeUbah, SesiUbah } from '@shared/tipe'

/**
 * Jembatan aman main ↔ renderer.
 * Renderer tidak pernah menyentuh Node atau Electron langsung; semua lewat sini.
 * Tiap fungsi hanya memanggil satu kanal tetap — renderer tidak bisa memilih kanal sendiri.
 */
const api: ApiFungu = {
  namaApp: NAMA_APP,
  platform: process.platform,
  versiElectron: process.versions.electron,

  node: {
    pohon: (opsi) => ipcRenderer.invoke(KANAL.nodePohon, opsi),
    ambil: (id) => ipcRenderer.invoke(KANAL.nodeAmbil, id),
    buat: (data: NodeBaru) => ipcRenderer.invoke(KANAL.nodeBuat, data),
    ubah: (id: number, ubah: NodeUbah) => ipcRenderer.invoke(KANAL.nodeUbah, id, ubah),
    pindah: (id: number, parentId: number | null) =>
      ipcRenderer.invoke(KANAL.nodePindah, id, parentId),
    arsip: (id: number, diarsip?: boolean) => ipcRenderer.invoke(KANAL.nodeArsip, id, diarsip),
    pulihkan: (id: number) => ipcRenderer.invoke(KANAL.nodePulihkan, id),
    hapus: (id: number) => ipcRenderer.invoke(KANAL.nodeHapus, id),
    statusGrup: (id: number) => ipcRenderer.invoke(KANAL.nodeStatusGrup, id),
    daftarChat: (minta) => ipcRenderer.invoke(KANAL.nodeDaftarChat, minta)
  },

  sesi: {
    ambil: (nodeId) => ipcRenderer.invoke(KANAL.sesiAmbil, nodeId),
    daftar: () => ipcRenderer.invoke(KANAL.sesiDaftar),
    ubah: (nodeId: number, ubah: SesiUbah) => ipcRenderer.invoke(KANAL.sesiUbah, nodeId, ubah)
  }
}

contextBridge.exposeInMainWorld('fungu', api)

export type FunguApi = ApiFungu
