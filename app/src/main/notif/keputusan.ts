import type { StatusChat } from '@shared/tipe'

/** Status yang layak diberi tahu ke user (K-11, tabel status di ARSITEKTUR.md). */
export type StatusNotifikasi = 'butuh_kamu' | 'kendala'

export interface IsiNotifikasi {
  judul: string
  isi: string
}

const BATAS_NAMA = 60

const adalahStatusNotifikasi = (s: StatusChat): s is StatusNotifikasi =>
  s === 'butuh_kamu' || s === 'kendala'

/** Nama chat dipotong supaya notifikasi tetap rapi. */
function ringkasNama(nama: string): string {
  const bersih = nama.replace(/\s+/g, ' ').trim()
  if (bersih === '') return 'Chat tanpa nama'
  return bersih.length > BATAS_NAMA ? `${bersih.slice(0, BATAS_NAMA - 1)}…` : bersih
}

/**
 * Teks notifikasi. Sengaja cuma nama chat + alasan umum: isi pesan, perintah, atau
 * pesan galat agent tidak ikut, karena bisa memuat data sensitif dan notifikasi tampil di layar kunci.
 */
export function susunNotifikasi(status: StatusNotifikasi, namaChat: string): IsiNotifikasi {
  const nama = ringkasNama(namaChat)
  return status === 'butuh_kamu'
    ? { judul: `${nama} butuh kamu`, isi: 'Agent lagi menunggu jawaban atau izinmu.' }
    : { judul: `${nama} ada kendala`, isi: 'Ada yang tersendat. Buka Fungu untuk melihatnya.' }
}

export interface MasukanKeputusan {
  /** Status baru chat. */
  ke: StatusChat
  /** Status terakhir yang sudah dinotifikasikan untuk chat ini (`null` = belum/sudah direset). */
  terakhirDinotifikasi: StatusNotifikasi | null
  /** Jendela Fungu sedang fokus. */
  jendelaFokus: boolean
  /** Chat ini sedang terbuka di jendela. */
  chatSedangDibuka: boolean
}

export interface HasilKeputusan {
  /** Tampilkan notifikasi untuk status ini. */
  notifikasi: StatusNotifikasi | null
  /** Nilai baru `terakhirDinotifikasi` untuk chat ini. */
  terakhirDinotifikasi: StatusNotifikasi | null
}

/**
 * Putuskan perlu-tidaknya notifikasi (murni).
 * - Hanya saat status menjadi `butuh_kamu` atau `kendala`.
 * - Tidak diulang untuk status yang sama; status lain mengosongkan ingatan, jadi
 *   `kendala` → `jalan` → `kendala` tetap diberi tahu lagi.
 * - Tidak muncul kalau user sedang melihat chat itu (jendela fokus + chat terbuka). Dalam kasus itu
 *   statusnya dianggap sudah dilihat, jadi tidak ada notifikasi susulan untuk status yang sama.
 */
export function putuskanNotifikasi(m: MasukanKeputusan): HasilKeputusan {
  if (!adalahStatusNotifikasi(m.ke)) return { notifikasi: null, terakhirDinotifikasi: null }
  if (m.terakhirDinotifikasi === m.ke) {
    return { notifikasi: null, terakhirDinotifikasi: m.ke }
  }
  if (m.jendelaFokus && m.chatSedangDibuka) {
    return { notifikasi: null, terakhirDinotifikasi: m.ke }
  }
  return { notifikasi: m.ke, terakhirDinotifikasi: m.ke }
}
