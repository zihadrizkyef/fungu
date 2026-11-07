/** Pembangun model tampilan pohon dari data DB. Khusus renderer kanvas. */
import type { JenisProvider, Node, PemakaianNode, Sesi, StatusChat } from '@shared/tipe'
import { jumlahkanPemakaian, pemakaianKartu, type PemakaianKartu } from './pemakaian'

/** Folder kerja yang berlaku untuk satu node (T-069). */
export interface FolderKartu {
  path: string
  /** `sendiri` = diatur di node ini; `warisan` = dari grup di atasnya. */
  asal: 'sendiri' | 'warisan'
  /** Nama grup pemilik folder bila `warisan`. */
  asalNama: string | null
}

/** Satu kotak node di kanvas, beserta turunannya dan info tampilan. */
export interface Kartu {
  node: Node
  anak: Kartu[]
  /** Status sesi; hanya terisi untuk node chat. */
  status: StatusChat | null
  /** Baris terakhir yang tampil di kartu chat (dari `sesi.ringkasan`). */
  ringkasan: string | null
  /** Warna efektif: milik sendiri atau warisan induk terdekat. */
  warna: string
  /** Jumlah chat per status di bawah grup; kosong untuk chat. */
  hitung: Partial<Record<StatusChat, number>>
  /** Waktu sesi terakhir bergerak; dipakai mengurutkan chat (K-16). */
  aktifTerakhir: string | null
  /** Jumlah chat `beres` langsung di grup ini yang tidak digambar (chip `✓ N`, K-16). */
  beres: number
  /** Hanya kartu "+N chat lainnya": jumlah chat yang tidak digambar. Null untuk kartu biasa. */
  lainnya: number | null
  /** Grup yang dilipat: `anak` dikosongkan, isinya ada di `pratinjau` (T-024). */
  dilipat: boolean
  /** Isi grup yang dilipat, untuk digambar mini. Kosong kalau tidak dilipat. */
  pratinjau: Kartu[]
  /** Jumlah chat di bawah grup yang dilipat (tanpa yang diarsip). */
  jumlahChat: number
  /** Folder kerja efektif: milik sendiri atau warisan induk terdekat; null bila tidak ada. */
  folder: FolderKartu | null
  /** Chat `openai_compat` tanpa folder: alat baca/tulis/jalankan tidak bisa jalan (K-20). */
  perluFolder: boolean
  /** Chat yang sudah punya sesi dan folder kerja: folder dikunci dan tidak bisa diganti (K-53). */
  folderKunci: boolean
  /** Biaya dan token: milik sendiri (chat) atau jumlah cabang (grup); null bila belum ada (T-051). */
  pemakaian: PemakaianKartu | null
}

const WARNA_BAKU = '#999999'

/** Status sesi → variabel warna tema (mengikuti mockup). */
export const WARNA_STATUS: Record<StatusChat, string> = {
  jalan: 'var(--run)',
  butuh_kamu: 'var(--ask)',
  nunggu: 'var(--idle)',
  beres: 'var(--done)',
  kendala: 'var(--err)'
}

/** Label ramah untuk tiap status (istilah di AGENTS.md). */
export const LABEL_STATUS: Record<StatusChat, string> = {
  jalan: 'Lagi jalan',
  butuh_kamu: 'Butuh kamu',
  nunggu: 'Nunggu',
  beres: 'Beres',
  kendala: 'Ada kendala'
}

/** Urutan badge status pada kartu grup: yang mengganggu tampil dulu. */
export const URUTAN_HITUNG: StatusChat[] = ['butuh_kamu', 'kendala', 'jalan']

/** Folder kerja yang berlaku untuk `node`, sama aturannya dengan view `node_folder` di main. */
export function cariFolder(node: Node, nodePerId: ReadonlyMap<number, Node>): FolderKartu | null {
  if (node.folder_kerja) return { path: node.folder_kerja, asal: 'sendiri', asalNama: null }
  const dilihat = new Set<number>([node.id])
  for (let i = node.parent_id; i !== null && !dilihat.has(i);) {
    dilihat.add(i)
    const induk = nodePerId.get(i)
    if (!induk) break
    if (induk.folder_kerja) {
      return { path: induk.folder_kerja, asal: 'warisan', asalNama: induk.nama }
    }
    i = induk.parent_id
  }
  return null
}

/** Bangun hutan kartu dari node & sesi mentah. Urutan anak mengikuti `urutan`. */
export function bangunPohon(
  nodeSemua: Node[],
  sesiSemua: Sesi[],
  jenisProvider: ReadonlyMap<number, JenisProvider> = new Map(),
  pemakaianNode: Readonly<Record<number, PemakaianNode>> = {}
): Kartu[] {
  const sesiPerNode = new Map(sesiSemua.map((s) => [s.node_id, s]))
  const nodePerId = new Map(nodeSemua.map((n) => [n.id, n]))
  const anakPerInduk = new Map<number | null, Node[]>()
  for (const n of nodeSemua) {
    const daftar = anakPerInduk.get(n.parent_id) ?? []
    daftar.push(n)
    anakPerInduk.set(n.parent_id, daftar)
  }
  for (const daftar of anakPerInduk.values()) {
    daftar.sort((a, b) => a.urutan - b.urutan || a.id - b.id)
  }

  const warnaInduk = (id: number | null): string => {
    for (let i = id; i !== null;) {
      const induk = nodePerId.get(i)
      if (!induk) break
      if (induk.warna) return induk.warna
      i = induk.parent_id
    }
    return WARNA_BAKU
  }

  const bangun = (n: Node): Kartu => {
    const anak = (anakPerInduk.get(n.id) ?? []).map(bangun)
    const sesiIni = n.jenis === 'chat' ? (sesiPerNode.get(n.id) ?? null) : null
    const folder = cariFolder(n, nodePerId)
    const kartu: Kartu = {
      node: n,
      anak,
      status: sesiIni?.status ?? null,
      ringkasan: sesiIni?.ringkasan ?? null,
      warna: n.warna ?? warnaInduk(n.parent_id),
      hitung: n.jenis === 'grup' ? hitungChat(anak) : {},
      aktifTerakhir: sesiIni?.aktif_terakhir ?? null,
      beres: 0,
      lainnya: null,
      dilipat: false,
      pratinjau: [],
      jumlahChat: 0,
      folder,
      perluFolder:
        sesiIni !== null &&
        folder === null &&
        jenisProvider.get(sesiIni.provider_id) === 'openai_compat',
      folderKunci: sesiIni !== null && folder !== null,
      pemakaian:
        n.jenis === 'chat'
          ? pemakaianKartu(pemakaianNode[n.id])
          : jumlahkanPemakaian(anak.map((a) => a.pemakaian))
    }
    return kartu
  }

  return (anakPerInduk.get(null) ?? []).map(bangun)
}

/** Jumlah chat per status di bawah kartu grup, sedalam apa pun. */
function hitungChat(anak: Kartu[]): Partial<Record<StatusChat, number>> {
  const hasil: Partial<Record<StatusChat, number>> = {}
  const telusuri = (daftar: Kartu[]): void => {
    for (const k of daftar) {
      if (k.node.jenis === 'chat' && k.status) hasil[k.status] = (hasil[k.status] ?? 0) + 1
      else telusuri(k.anak)
    }
  }
  telusuri(anak)
  return hasil
}

/** Semua kartu dalam satu daftar rata, urutan depth-first. */
export function ratakanKartu(hutan: Kartu[]): Kartu[] {
  const hasil: Kartu[] = []
  const telusuri = (daftar: Kartu[]): void => {
    for (const k of daftar) {
      hasil.push(k)
      telusuri(k.anak)
    }
  }
  telusuri(hutan)
  return hasil
}
