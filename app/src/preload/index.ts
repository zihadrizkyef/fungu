import { contextBridge, ipcRenderer } from 'electron'
import { NAMA_APP } from '@shared/konstanta'
import { KANAL } from '@shared/ipc'
import type { ApiFungu } from '@shared/ipc'
import type { CatatanSesi, EventBaru, Node, NodeBaru, NodeUbah, SesiUbah } from '@shared/tipe'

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
    jadikanChat: (id: number) => ipcRenderer.invoke(KANAL.nodeJadikanChat, id),
    sumberTerakhir: (id: number) => ipcRenderer.invoke(KANAL.nodeSumberTerakhir, id),
    modeIzin: (id: number) => ipcRenderer.invoke(KANAL.nodeModeIzin, id),
    simpanModeIzin: (id: number, mode: string) =>
      ipcRenderer.invoke(KANAL.nodeModeIzinSimpan, id, mode),
    pindah: (id: number, parentId: number | null) =>
      ipcRenderer.invoke(KANAL.nodePindah, id, parentId),
    arsip: (id: number, diarsip?: boolean) => ipcRenderer.invoke(KANAL.nodeArsip, id, diarsip),
    pulihkan: (id: number) => ipcRenderer.invoke(KANAL.nodePulihkan, id),
    hapus: (id: number) => ipcRenderer.invoke(KANAL.nodeHapus, id),
    statusGrup: (id: number) => ipcRenderer.invoke(KANAL.nodeStatusGrup, id),
    daftarChat: (minta) => ipcRenderer.invoke(KANAL.nodeDaftarChat, minta),
    cari: (minta) => ipcRenderer.invoke(KANAL.nodeCari, minta),
    dengarkanBerubah: (fn) => {
      const penerima = (_e: unknown, node: Node): void => fn(node)
      ipcRenderer.on(KANAL.nodeBerubah, penerima)
      return () => {
        ipcRenderer.off(KANAL.nodeBerubah, penerima)
      }
    }
  },

  sesi: {
    ambil: (nodeId) => ipcRenderer.invoke(KANAL.sesiAmbil, nodeId),
    daftar: () => ipcRenderer.invoke(KANAL.sesiDaftar),
    ubah: (nodeId: number, ubah: SesiUbah) => ipcRenderer.invoke(KANAL.sesiUbah, nodeId, ubah),
    kirim: (minta) => ipcRenderer.invoke(KANAL.sesiKirim, minta),
    hentikan: (nodeId: number) => ipcRenderer.invoke(KANAL.sesiHentikan, nodeId),
    urungkan: (nodeId: number) => ipcRenderer.invoke(KANAL.sesiUrungkan, nodeId),
    catat: (nodeId: number, catatan: CatatanSesi) =>
      ipcRenderer.invoke(KANAL.sesiCatat, nodeId, catatan)
  },

  izin: {
    jawab: (id: string, boleh: boolean, terus?: boolean, jawaban?: Record<string, string>) =>
      ipcRenderer.invoke(KANAL.izinJawab, id, boleh, terus === true, jawaban),
    // T-137 (C10): selalu izinkan semua izin chat ini selama sesi prosesnya hidup.
    selalu: (nodeId: number, aktif: boolean) => ipcRenderer.invoke(KANAL.izinSelalu, nodeId, aktif),
    // T-137 (C03): kelola aturan izin per folder kerja.
    aturan: (folder: string) => ipcRenderer.invoke(KANAL.izinAturanDaftar, folder),
    aturanTambah: (folder: string, alat: string, pola: string) =>
      ipcRenderer.invoke(KANAL.izinAturanTambah, folder, alat, pola),
    aturanHapus: (id: number) => ipcRenderer.invoke(KANAL.izinAturanHapus, id)
  },

  folder: {
    pilih: () => ipcRenderer.invoke(KANAL.folderPilih),
    ada: (paths: string[]) => ipcRenderer.invoke(KANAL.folderAda, paths)
  },

  berkas: {
    buka: (minta) => ipcRenderer.invoke(KANAL.berkasBuka, minta),
    unduhGambar: (minta) => ipcRenderer.invoke(KANAL.berkasUnduhGambar, minta),
    izinkan: (minta) => ipcRenderer.invoke(KANAL.berkasIzinkan, minta)
  },

  lampiran: {
    baca: (jalur: string) => ipcRenderer.invoke(KANAL.lampiranBaca, jalur)
  },

  event: {
    daftar: (minta) => ipcRenderer.invoke(KANAL.eventDaftar, minta),
    dengarkan: (fn) => {
      // Dibungkus supaya renderer tidak menerima objek `IpcRendererEvent` (berisi sender).
      const penerima = (_e: unknown, data: EventBaru): void => fn(data)
      ipcRenderer.on(KANAL.eventBaru, penerima)
      return () => {
        ipcRenderer.off(KANAL.eventBaru, penerima)
      }
    }
  },

  pemakaian: {
    ringkas: () => ipcRenderer.invoke(KANAL.pemakaianRingkas)
  },

  mcp: {
    daftar: () => ipcRenderer.invoke(KANAL.mcpDaftar),
    simpan: (masuk) => ipcRenderer.invoke(KANAL.mcpSimpan, masuk),
    hapus: (id: number) => ipcRenderer.invoke(KANAL.mcpHapus, id),
    uji: (id: number) => ipcRenderer.invoke(KANAL.mcpUji, id),
    impor: (nama: string[]) => ipcRenderer.invoke(KANAL.mcpImpor, nama)
  },

  chat: {
    dengarkanBuka: (fn) => {
      const penerima = (_e: unknown, nodeId: number): void => fn(nodeId)
      ipcRenderer.on(KANAL.chatBuka, penerima)
      return () => {
        ipcRenderer.off(KANAL.chatBuka, penerima)
      }
    },
    laporkanTerbuka: (nodeId) => ipcRenderer.send(KANAL.chatDibuka, nodeId)
  },

  pemicu: {
    perintah: (nodeId) => ipcRenderer.invoke(KANAL.pemicuPerintah, nodeId),
    berkas: (nodeId, kueri) => ipcRenderer.invoke(KANAL.pemicuBerkas, nodeId, kueri),
    chat: (nodeId) => ipcRenderer.invoke(KANAL.pemicuChat, nodeId),
    subagent: (nodeId) => ipcRenderer.invoke(KANAL.pemicuSubagent, nodeId)
  },

  provider: {
    daftar: () => ipcRenderer.invoke(KANAL.providerDaftar),
    buat: (data) => ipcRenderer.invoke(KANAL.providerBuat, data),
    ubah: (id, ubah) => ipcRenderer.invoke(KANAL.providerUbah, id, ubah),
    hapus: (id) => ipcRenderer.invoke(KANAL.providerHapus, id),
    tes: (id) => ipcRenderer.invoke(KANAL.providerTes, id),
    modelClaude: () => ipcRenderer.invoke(KANAL.providerModelClaude)
  },
  loginClaude: {
    mulai: (nodeId) => ipcRenderer.invoke(KANAL.loginClaudeMulai, nodeId),
    batal: () => ipcRenderer.invoke(KANAL.loginClaudeBatal),
    salinTautan: () => ipcRenderer.invoke(KANAL.loginClaudeSalinTautan)
  }
}

contextBridge.exposeInMainWorld('fungu', api)

export type FunguApi = ApiFungu
