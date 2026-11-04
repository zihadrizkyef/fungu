/** Logika murni panel "Semua chat di grup" (K-16): label, catatan tab, dan penggabungan halaman. */
import { CHAT_PER_HALAMAN } from '@shared/konstanta'
import type { BarisDaftarChat, TabDaftarChat } from '@shared/tipe'
import { BATAS_CHAT } from './aturan-tampil'

const MS_HARI = 86_400_000

/** Waktu SQLite (`datetime('now')`, UTC tanpa zona) atau ISO bisa dibaca keduanya. */
function bacaWaktu(teks: string): number {
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(teks) ? teks : `${teks.replace(' ', 'T')}Z`
  return Date.parse(iso)
}

/** "hari ini", "kemarin", "3 hari lalu", "2 minggu lalu", "3 bulan lalu". Kosong kalau waktunya tidak ada. */
export function labelUmur(waktu: string | null, sekarang: number): string {
  if (!waktu) return ''
  const t = bacaWaktu(waktu)
  if (Number.isNaN(t)) return ''
  const hari = Math.max(0, Math.floor((sekarang - t) / MS_HARI))
  if (hari === 0) return 'hari ini'
  if (hari === 1) return 'kemarin'
  if (hari < 14) return `${hari} hari lalu`
  if (hari < 60) return `${Math.floor(hari / 7)} minggu lalu`
  return `${Math.floor(hari / 30)} bulan lalu`
}

/** Keterangan kecil di bawah nama chat: jalur grup, lalu kapan terakhir bergerak. */
export function infoBaris(baris: BarisDaftarChat, tab: TabDaftarChat, sekarang: number): string {
  const umur = labelUmur(baris.aktif_terakhir, sekarang)
  const waktu =
    tab === 'beres'
      ? umur
        ? `beres ${umur}`
        : 'beres'
      : umur
        ? `aktif ${umur}`
        : 'belum ada kabar'
  return baris.jalur ? `${baris.jalur} · ${waktu}` : waktu
}

/** Catatan di bawah kotak saring, sesuai mockup. */
export function catatanTab(tab: TabDaftarChat): string {
  switch (tab) {
    case 'aktif':
      return `Kanvas cuma menggambar ${BATAS_CHAT} teratas. Selebihnya ada di sini, ${CHAT_PER_HALAMAN} per halaman.`
    case 'beres':
      return 'Tidak digambar di kanvas. Kalau sudah lama beres, nanti pindah ke arsip sendiri.'
    case 'arsip':
      return `Arsip tidak dimuat ke kanvas sama sekali. Ditampilkan ${CHAT_PER_HALAMAN} per halaman.`
  }
}

/** Teks saat daftar kosong. */
export function teksKosong(tab: TabDaftarChat, adaSaringan: boolean): string {
  if (adaSaringan) return 'Tidak ada yang cocok.'
  return {
    aktif: 'Tidak ada chat aktif.',
    beres: 'Belum ada yang beres.',
    arsip: 'Arsip masih kosong.'
  }[tab]
}

/** Sisa baris yang belum dimuat; dipakai tombol "Muat 30 lagi". */
export function sisaBaris(total: number, dimuat: number): number {
  return Math.max(0, total - dimuat)
}

/** Tambahkan halaman berikutnya tanpa menggandakan baris yang sudah ada. */
export function gabungHalaman(lama: BarisDaftarChat[], baru: BarisDaftarChat[]): BarisDaftarChat[] {
  const ada = new Set(lama.map((b) => b.node_id))
  return [...lama, ...baru.filter((b) => !ada.has(b.node_id))]
}

/** Buang satu baris setelah chat-nya dipulihkan dari arsip (T-067). */
export function tanpaBaris(baris: BarisDaftarChat[], nodeId: number): BarisDaftarChat[] {
  return baris.filter((b) => b.node_id !== nodeId)
}

/** Kabar setelah memulihkan. Chat yang tadinya `beres` kembali sebagai `nunggu` (K-18). */
export function pesanPulih(nama: string, dariBeres: boolean): string {
  return dariBeres ? `“${nama}” kembali ke kanvas sebagai Nunggu.` : `“${nama}” kembali ke kanvas.`
}

/** Keterangan tombol baris yang membuka panel chat (T-062). */
export function judulBuka(nama: string): string {
  return `Buka chat “${nama.trim() || 'tanpa nama'}”`
}
