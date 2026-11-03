import type { Node, NodeBaru, NodeUbah, Sesi, SesiUbah, StatusChat } from './tipe'

/** Nama kanal IPC. Satu tempat, dipakai main dan preload. */
export const KANAL = {
  nodePohon: 'node:pohon',
  nodeAmbil: 'node:ambil',
  nodeBuat: 'node:buat',
  nodeUbah: 'node:ubah',
  nodePindah: 'node:pindah',
  nodeArsip: 'node:arsip',
  nodeHapus: 'node:hapus',
  nodeStatusGrup: 'node:status-grup',
  sesiAmbil: 'sesi:ambil',
  sesiDaftar: 'sesi:daftar',
  sesiStatus: 'sesi:status',
  sesiUbah: 'sesi:ubah'
} as const

/** Jembatan `window.fungu` yang dipasang preload. */
export interface ApiFungu {
  namaApp: string
  platform: string
  versiElectron: string
  node: {
    pohon(opsi?: { termasukArsip?: boolean }): Promise<Node[]>
    ambil(id: number): Promise<Node | null>
    buat(data: NodeBaru): Promise<Node>
    ubah(id: number, ubah: NodeUbah): Promise<Node>
    pindah(id: number, parentId: number | null): Promise<Node>
    arsip(id: number, diarsip?: boolean): Promise<Node>
    hapus(id: number): Promise<void>
    statusGrup(id: number): Promise<Partial<Record<StatusChat, number>>>
  }
  sesi: {
    ambil(nodeId: number): Promise<Sesi | null>
    daftar(): Promise<Sesi[]>
    ubah(nodeId: number, ubah: SesiUbah): Promise<Sesi>
  }
}
