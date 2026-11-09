/**
 * Cari di dalam satu percakapan (B08, T-133). Fungsi murni: tidak menyentuh DOM.
 *
 * Keterbatasan yang memang disengaja: pencarian hanya pada pesan yang **sudah dimuat**
 * (lihat B09). UI-nya menyebutkan ini supaya user tidak bingung saat chatnya panjang.
 * Sorot di balon memakai outline (bukan `<mark>` di dalam markdown) supaya render
 * markdown tidak bisa rusak.
 */
import type { ItemChat } from './pesan'

/** Satu lokasi kecocokan: balon tempat dia + potongan konteksnya. */
export interface HasilCari {
  /** Id item chat balon yang memuat kecocokan. */
  idItem: string
  /** Potongan teks di sekitar kecocokan (untuk tooltip/navigasi). */
  cuplikan: string
}

/** Panjang cuplikan di sekitar kecocokan. */
const BATAS_CUPLIKAN = 80

/** Semua teks yang bisa dicari dari satu item chat. */
export function teksCariItem(item: ItemChat): string {
  switch (item.jenis) {
    case 'user':
      return item.teks
    case 'teks':
    case 'thinking':
    case 'galat':
    case 'catatan':
      return item.teks
    case 'tool':
      return [item.ringkas, item.masukan, item.keluaran ?? ''].join('\n')
    case 'diff':
      return `${item.berkas}\n${item.baris.map((b) => b.teks).join('\n')}`
    case 'login':
      return item.pesan
    case 'izin':
      return [item.alat, item.ringkas, item.detail ?? ''].join('\n')
    default:
      return ''
  }
}

/** Potongan teks di sekitar posisi kecocokan. */
function cuplikanSekitar(teks: string, mulai: number, panjang: number): string {
  const dari = Math.max(0, mulai - BATAS_CUPLIKAN / 2)
  const sampai = Math.min(teks.length, mulai + panjang + BATAS_CUPLIKAN / 2)
  const potong = teks.slice(dari, sampai).replace(/\s+/g, ' ').trim()
  return `${dari > 0 ? '…' : ''}${potong}${sampai < teks.length ? '…' : ''}`
}

/**
 * Cari `kueri` (tidak peka huruf besar-kecil) di semua item yang dimuat.
 * Satu kecocokan = satu entri, jadi panjang hasil = angka "x/17" di bilah cari.
 * Kueri kosong → daftar kosong.
 */
export function cariDiChat(items: readonly ItemChat[], kueri: string): HasilCari[] {
  const polos = kueri.trim().toLowerCase()
  if (polos === '') return []
  const hasil: HasilCari[] = []
  for (const item of items) {
    const teks = teksCariItem(item)
    if (teks === '') continue
    const kuda = teks.toLowerCase()
    let posisi = kuda.indexOf(polos)
    while (posisi !== -1) {
      hasil.push({ idItem: item.id, cuplikan: cuplikanSekitar(teks, posisi, polos.length) })
      posisi = kuda.indexOf(polos, posisi + Math.max(1, polos.length))
    }
  }
  return hasil
}

/** Indeks berikutnya dengan arah 1 (turun) atau -1 (naik), melingkar. */
export function geserIndeksCari(indeks: number, jumlah: number, arah: 1 | -1): number {
  if (jumlah <= 0) return 0
  return (indeks + arah + jumlah) % jumlah
}
