/** Logika murni untuk mengelola node (T-023): tambah, ganti nama, pindah, arsip, hapus. Tanpa DOM. */
import type { Node } from '@shared/tipe'

export const NAMA_MAKS = 200

export type JenisNode = Node['jenis']

/** Nama sementara untuk node yang baru dibuat, sebelum user mengetik nama sendiri. */
export const namaBawaan = (jenis: JenisNode): string =>
  jenis === 'chat' ? 'Chat baru' : 'Grup baru'

/** Nama sementara node kotak dari klik 2× di kanvas (T-073); jenisnya belum tentu grup selamanya. */
export const NAMA_NODE_BARU = 'Node baru'

/**
 * Potong teks panjang di tengah ("olsera-p…service") supaya awal dan akhir nama tetap terbaca (T-090).
 * Teks yang muat dikembalikan apa adanya.
 */
export function potongTengah(teks: string, maks: number): string {
  if (maks < 3 || teks.length <= maks) return teks
  const depan = Math.ceil((maks - 1) / 2)
  const belakang = Math.floor((maks - 1) / 2)
  return `${teks.slice(0, depan)}…${teks.slice(teks.length - belakang)}`
}

/**
 * Node ini boleh dijadikan chat? Hanya grup yang belum punya isi. Isi yang diarsipkan tidak
 * ikut terlihat di kanvas, tapi tetap dihitung di main (`jadikanChat`), jadi di sana tetap ditolak.
 */
export function bisaJadiChat(semua: readonly Node[], id: number): boolean {
  const node = semua.find((n) => n.id === id)
  if (!node || node.jenis !== 'grup') return false
  return !semua.some((n) => n.parent_id === id)
}

/** Nama yang sudah dirapikan, atau null kalau kosong / terlalu panjang. */
export function namaValid(teks: string): string | null {
  const bersih = teks.trim()
  return bersih.length > 0 && bersih.length <= NAMA_MAKS ? bersih : null
}

/** Id node ini beserta semua turunannya, sedalam apa pun. */
export function idTurunan(semua: readonly Node[], id: number): Set<number> {
  const anakPerInduk = new Map<number, number[]>()
  for (const n of semua) {
    if (n.parent_id === null) continue
    const daftar = anakPerInduk.get(n.parent_id) ?? []
    daftar.push(n.id)
    anakPerInduk.set(n.parent_id, daftar)
  }
  const hasil = new Set<number>([id])
  const antre = [id]
  while (antre.length > 0) {
    for (const anak of anakPerInduk.get(antre.pop()!) ?? []) {
      if (!hasil.has(anak)) {
        hasil.add(anak)
        antre.push(anak)
      }
    }
  }
  return hasil
}

/** Jumlah grup dan chat di dalam node (tidak menghitung node itu sendiri). */
export function hitungIsi(semua: readonly Node[], id: number): { grup: number; chat: number } {
  const turunan = idTurunan(semua, id)
  const hasil = { grup: 0, chat: 0 }
  for (const n of semua) {
    if (n.id === id || !turunan.has(n.id)) continue
    hasil[n.jenis === 'chat' ? 'chat' : 'grup']++
  }
  return hasil
}

export interface BarisTujuan {
  node: Node
  kedalaman: number
  /** Tidak boleh dipilih: node itu sendiri dan turunannya. */
  nonaktif: boolean
  /** Induk node yang dipindah saat ini. */
  sekarang: boolean
}

/** Pohon grup untuk dialog "Pindahkan ke…", urut depth-first. Chat tidak bisa jadi tujuan. */
export function daftarTujuan(
  semua: readonly Node[],
  id: number | readonly number[]
): BarisTujuan[] {
  const ids = typeof id === 'number' ? [id] : id
  const asal = semua.find((n) => n.id === ids[0])
  // Beberapa node sekaligus: tidak ada yang boleh jadi induk dirinya atau turunannya.
  const terlarang = new Set<number>()
  for (const i of ids) for (const t of idTurunan(semua, i)) terlarang.add(t)
  const grup = semua.filter((n) => n.jenis === 'grup')
  const urut = (a: Node, b: Node): number => a.urutan - b.urutan || a.id - b.id
  const hasil: BarisTujuan[] = []
  const telusuri = (induk: number | null, kedalaman: number): void => {
    for (const n of grup.filter((g) => g.parent_id === induk).sort(urut)) {
      hasil.push({
        node: n,
        kedalaman,
        nonaktif: terlarang.has(n.id),
        sekarang: asal?.parent_id === n.id
      })
      telusuri(n.id, kedalaman + 1)
    }
  }
  telusuri(null, 0)
  return hasil
}

/** Daftar node tanpa `id` dan seluruh turunannya (setelah dihapus atau diarsipkan). */
export function tanpaTurunan(semua: readonly Node[], id: number): Node[] {
  const buang = idTurunan(semua, id)
  return semua.filter((n) => !buang.has(n.id))
}

/** Jumlah chat di dalam node, termasuk node itu sendiri bila ia chat (untuk konfirmasi hapus banyak). */
export function hitungIsiChat(semua: readonly Node[], id: number): number {
  const turunan = idTurunan(semua, id)
  return semua.filter((n) => turunan.has(n.id) && n.jenis === 'chat').length
}
