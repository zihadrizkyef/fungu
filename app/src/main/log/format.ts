/** Format dan aturan berkas log (murni, tanpa fs/Electron supaya mudah dites). */
import { samarkanRahasia } from './redaksi'

export type TingkatLog = 'INFO' | 'WARN' | 'ERROR'

/** Satu pesan dipotong di sini supaya satu stderr raksasa tidak memenuhi disk. */
export const BATAS_PESAN = 4000
/** Berkas satu hari berhenti menerima tulisan di ukuran ini. */
export const BATAS_BERKAS_BYTE = 5 * 1024 * 1024
/** Berkas log lebih tua dari ini (hari) dihapus saat aplikasi mulai. */
export const HARI_SIMPAN = 7

const dua = (n: number): string => String(n).padStart(2, '0')

/** `fungu-2026-11-07.log` (tanggal lokal, bukan UTC, supaya cocok dengan hari yang dialami user). */
export function namaBerkasLog(waktu: Date): string {
  return `fungu-${waktu.getFullYear()}-${dua(waktu.getMonth() + 1)}-${dua(waktu.getDate())}.log`
}

/** Satu entri log; pesan multibaris disambung dengan indentasi supaya satu entri tetap terbaca utuh. */
export function formatBaris(
  waktu: Date,
  tingkat: TingkatLog,
  sumber: string,
  pesan: string
): string {
  let isi = samarkanRahasia(pesan).replace(/\r\n?/g, '\n').trimEnd()
  if (isi.length > BATAS_PESAN) isi = `${isi.slice(0, BATAS_PESAN)}… [+${isi.length - BATAS_PESAN}]`
  return `${waktu.toISOString()} [${tingkat}] ${sumber}  ${isi.replace(/\n/g, '\n    ')}\n`
}

/** Tanggal dari nama berkas log, atau `null` kalau namanya bukan berkas log Fungu. */
export function tanggalDariNama(nama: string): Date | null {
  const cocok = /^fungu-(\d{4})-(\d{2})-(\d{2})\.log$/.exec(nama)
  if (!cocok) return null
  return new Date(Number(cocok[1]), Number(cocok[2]) - 1, Number(cocok[3]))
}

/** Nama berkas yang sudah lewat masa simpan. Berkas yang bukan log Fungu tidak pernah disentuh. */
export function berkasKedaluwarsa(
  nama: readonly string[],
  sekarang: Date,
  hariSimpan = HARI_SIMPAN
): string[] {
  const hariIni = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate())
  return nama.filter((n) => {
    const t = tanggalDariNama(n)
    if (!t) return false
    const selisihHari = Math.round((hariIni.getTime() - t.getTime()) / 86_400_000)
    return selisihHari >= hariSimpan
  })
}
