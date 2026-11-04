import type {
  EventBaru,
  EventChat,
  HalamanDaftarChat,
  Node,
  NodeBaru,
  NodeUbah,
  PermintaanDaftarChat,
  PermintaanEvent,
  ProviderBaru,
  ProviderTampil,
  ProviderUbah,
  Sesi,
  SesiUbah,
  StatusChat
} from './tipe'

/** Nama kanal IPC. Satu tempat, dipakai main dan preload. */
export const KANAL = {
  nodePohon: 'node:pohon',
  nodeAmbil: 'node:ambil',
  nodeBuat: 'node:buat',
  nodeUbah: 'node:ubah',
  nodePindah: 'node:pindah',
  nodeArsip: 'node:arsip',
  nodePulihkan: 'node:pulihkan',
  nodeHapus: 'node:hapus',
  nodeStatusGrup: 'node:status-grup',
  nodeDaftarChat: 'node:daftar-chat',
  sesiAmbil: 'sesi:ambil',
  sesiDaftar: 'sesi:daftar',
  sesiStatus: 'sesi:status',
  sesiUbah: 'sesi:ubah',
  eventDaftar: 'event:daftar',
  /** main → renderer: satu event baru untuk panel chat. */
  eventBaru: 'event:baru',
  /** main → renderer: buka chat ini (klik notifikasi, T-065). */
  chatBuka: 'chat:buka',
  /** renderer → main: chat yang sedang terbuka (`null` = tidak ada). */
  chatDibuka: 'chat:dibuka',
  providerDaftar: 'provider:daftar',
  providerBuat: 'provider:buat',
  providerUbah: 'provider:ubah',
  providerHapus: 'provider:hapus'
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
    pulihkan(id: number): Promise<Node>
    hapus(id: number): Promise<void>
    statusGrup(id: number): Promise<Partial<Record<StatusChat, number>>>
    daftarChat(minta: PermintaanDaftarChat): Promise<HalamanDaftarChat>
  }
  sesi: {
    ambil(nodeId: number): Promise<Sesi | null>
    daftar(): Promise<Sesi[]>
    ubah(nodeId: number, ubah: SesiUbah): Promise<Sesi>
  }
  event: {
    daftar(minta: PermintaanEvent): Promise<EventChat[]>
    /** Berlangganan event baru. Mengembalikan fungsi untuk berhenti berlangganan. */
    dengarkan(fn: (e: EventBaru) => void): () => void
  }
  chat: {
    /** Berlangganan permintaan "buka chat ini" dari klik notifikasi (T-065). */
    dengarkanBuka(fn: (nodeId: number) => void): () => void
    /** Laporkan chat yang sedang terbuka supaya notifikasi untuk chat itu tidak muncul. */
    laporkanTerbuka(nodeId: number | null): void
  }
  provider: {
    daftar(): Promise<ProviderTampil[]>
    buat(data: ProviderBaru): Promise<ProviderTampil>
    ubah(id: number, ubah: ProviderUbah): Promise<ProviderTampil>
    hapus(id: number): Promise<void>
  }
}
