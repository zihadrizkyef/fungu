/** Logika murni palet pencarian Ctrl K (T-052). Tanpa DOM. */
import type { HasilCari, JawabanCari } from '@shared/tipe'

/** Geser pilihan satu langkah, berputar di ujung. `panjang` 0 selalu menghasilkan 0. */
export function geserPilihan(sekarang: number, arah: 1 | -1, panjang: number): number {
  if (panjang <= 0) return 0
  return (sekarang + arah + panjang) % panjang
}

/** Teks kecil di kaki palet: berapa yang cocok dari seluruh chat. */
export function infoCari(teks: string, jawaban: JawabanCari | null, memuat: boolean): string {
  if (jawaban === null) return memuat ? 'Mencari…' : ''
  const angka = (n: number): string => n.toLocaleString('id-ID')
  if (teks.trim() === '') {
    return `Belum beres · ketik untuk cari di ${angka(jawaban.total_chat)} chat`
  }
  return `${angka(jawaban.cocok)} cocok dari ${angka(jawaban.total_chat)} chat`
}

/** Baris kedua tiap hasil: jalur grup, dan cuplikan bila cocok di ringkasan atau isi chat. */
export function keteranganHasil(h: HasilCari): string {
  const bagian: string[] = []
  if (h.jalur !== '') bagian.push(h.jalur)
  if (h.cuplikan !== null)
    bagian.push(h.cocok === 'isi' ? `di percakapan: ${h.cuplikan}` : h.cuplikan)
  return bagian.join(' · ')
}
