/**
 * Kutip potongan percakapan ke komposer (T-129, GAP-FITUR A29).
 *
 * Murni: menyiapkan potongan terpilih jadi kutipan bernama sumber, membatasi jumlahnya, dan
 * menyusunnya jadi blok kutipan Markdown saat pesan dikirim. Tidak menyentuh React, DOM,
 * atau penyimpanan.
 */

/** Paling banyak kutipan yang boleh menunggu di komposer. */
export const BATAS_KUTIPAN = 8

/** Panjang potongan yang disimpan; selebihnya dipotong supaya pesan tidak membengkak. */
export const BATAS_TEKS_KUTIPAN = 2000

/** Dari siapa potongan itu diambil. */
export type PeranKutip = 'kamu' | 'agent'

/** Satu potongan percakapan yang menunggu ikut terkirim. */
export interface Kutipan {
  /** Kunci lokal untuk React (bukan id database). */
  id: string
  teks: string
  peran: PeranKutip
  /** Waktu pesan sumber (ms); `null` = balon yang masih bertumbuh, pakai waktu sekarang. */
  waktu: number | null
}

/** Nama sumber yang tampil di chip: `Kamu` atau `Agent`. */
export function peranKutip(peran: PeranKutip): string {
  return peran === 'kamu' ? 'Kamu' : 'Agent'
}

const duaAngka = (n: number): string => String(n).padStart(2, '0')

/** Label sumber satu kutipan: `Kamu · 14.02` (jam lokal, gaya mockup A29). */
export function labelSumber(
  peran: PeranKutip,
  waktu: number | null,
  sekarang = Date.now()
): string {
  const saat = new Date(waktu ?? sekarang)
  return `${peranKutip(peran)} · ${duaAngka(saat.getHours())}.${duaAngka(saat.getMinutes())}`
}

/**
 * Id event dari id item chat (`e12`, `e12b0`, `e12d` → `12`). `null` untuk balon yang masih
 * bertumbuh (delta) atau id lain, yang memang tidak punya waktu tersimpan.
 */
export function idEventDariItem(id: string): number | null {
  const cocok = /^e(\d+)/.exec(id)
  if (cocok === null) return null
  const angka = Number(cocok[1])
  return Number.isInteger(angka) && angka > 0 ? angka : null
}

/**
 * Waktu event tersimpan (`YYYY-MM-DD HH:MM:SS` dari SQLite, UTC) → ms. ISO yang sudah ada
 * zona waktunya dibaca apa adanya; nilai aneh jadi `null`.
 */
export function waktuEventKeMs(waktu: string): number | null {
  const bersih = waktu.trim()
  if (bersih === '') return null
  const polos = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(bersih)
  const iso =
    polos === null
      ? bersih
      : `${polos[1]}-${polos[2]}-${polos[3]}T${polos[4]}:${polos[5]}:${polos[6]}Z`
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : null
}

/**
 * Rapikan potongan pilihan: seragamkan akhir baris, buang spasi di ujung tiap baris, dan
 * pangkas baris kosong di awal/akhir. Panjang dibatasi `BATAS_TEKS_KUTIPAN`.
 */
export function rapikanKutipan(teks: string, maks: number = BATAS_TEKS_KUTIPAN): string {
  const baris = teks
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((b) => b.replace(/\s+$/, ''))
  while (baris.length > 0 && baris[0].trim() === '') baris.shift()
  while (baris.length > 0 && baris[baris.length - 1].trim() === '') baris.pop()
  const isi = baris.join('\n')
  if (isi.length <= maks) return isi
  return `${isi.slice(0, maks).replace(/\s+$/, '')} …`
}

/** Potongan pendek untuk chip: baris pertama, dipotong, spasi dirapatkan. */
export function cuplikKutipan(teks: string, maks = 80): string {
  const satu = teks.replace(/\s+/g, ' ').trim()
  if (satu === '') return '(kosong)'
  return satu.length <= maks ? satu : `${satu.slice(0, maks).replace(/\s+$/, '')}…`
}

/** Hasil menambah satu kutipan: daftar baru, atau pesan penolakan untuk user. */
export interface HasilTambahKutipan {
  daftar: Kutipan[]
  /** `null` = berhasil; selain itu pesan yang perlu diberitahukan. */
  pesan: string | null
}

/**
 * Tambah satu kutipan. Maksimal 8 (A29); potongan yang teksnya sudah ada tidak digandakan.
 * Id dibuat pemanggil supaya fungsi ini tetap murni.
 */
export function tambahKutipan(
  daftar: readonly Kutipan[],
  baru: Kutipan,
  batas = BATAS_KUTIPAN
): HasilTambahKutipan {
  const teks = rapikanKutipan(baru.teks)
  if (teks === '') return { daftar: [...daftar], pesan: 'Tidak ada teks yang dipilih.' }
  if (daftar.some((k) => k.teks === teks)) {
    return { daftar: [...daftar], pesan: 'Potongan itu sudah ada di komposer.' }
  }
  if (daftar.length >= batas) {
    return { daftar: [...daftar], pesan: `Paling banyak ${batas} kutipan per pesan.` }
  }
  return { daftar: [...daftar, { ...baru, teks }], pesan: null }
}

/** Buang satu kutipan lewat id-nya. */
export function buangKutipan(daftar: readonly Kutipan[], id: string): Kutipan[] {
  return daftar.filter((k) => k.id !== id)
}

/** Satu kutipan jadi blok Markdown: sumber ditebalkan di baris pertama, lalu isinya. */
function blokKutipan(k: Kutipan, sekarang: number): string {
  const isi = k.teks
    .split('\n')
    .map((b) => (b === '' ? '>' : `> ${b}`))
    .join('\n')
  return `> **${labelSumber(k.peran, k.waktu, sekarang)}**\n${isi}`
}

/**
 * Kutipan-kutipan jadi blok kutipan Markdown yang ditaruh **di atas** teks pesan.
 * Kutipan berurutan digabung satu blok dengan `>` kosong sebagai pemisah.
 */
export function susunKutipanMarkdown(daftar: readonly Kutipan[], sekarang = Date.now()): string {
  if (daftar.length === 0) return ''
  return daftar.map((k) => blokKutipan(k, sekarang)).join('\n>\n')
}

/** Isi pesan akhir: blok kutipan di atas, lalu ketikan user (kalau ada). */
export function gabungKutipan(
  teks: string,
  daftar: readonly Kutipan[],
  sekarang = Date.now()
): string {
  const blok = susunKutipanMarkdown(daftar, sekarang)
  const badan = teks.trim()
  if (blok === '') return badan
  return badan === '' ? blok : `${blok}\n\n${badan}`
}

/** Ada isi yang layak dikirim: ketikan, lampiran, atau setidaknya satu kutipan. */
export function adaIsiKirim(teks: string, jumlahLampiran: number, jumlahKutipan: number): boolean {
  return teks.trim() !== '' || jumlahLampiran > 0 || jumlahKutipan > 0
}
