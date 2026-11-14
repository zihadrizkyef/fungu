/**
 * Teks tray dan konfirmasi keluar (T-126). Murni supaya bisa diuji tanpa Electron.
 *
 * Pilihan user: tombol X tetap **keluar** seperti sekarang (bukan sembunyi ke tray), tapi
 * kalau masih ada chat yang bekerja Fungu bertanya sekali dulu. Tray dipakai sebagai jalan
 * pintas: buka jendela, lihat ringkasan status, dan keluar.
 */
import { NAMA_APP } from '@shared/konstanta'
import type { StatusChat } from '@shared/tipe'

export interface RingkasChat {
  /** Chat yang sedang dikerjakan agent. */
  jalan: number
  /** Chat yang menunggu jawaban user. */
  butuh: number
  /** Chat yang berhenti karena galat. */
  kendala: number
}

export function ringkasDari(jumlah: Partial<Record<StatusChat, number>>): RingkasChat {
  return {
    jalan: jumlah.jalan ?? 0,
    butuh: jumlah.butuh_kamu ?? 0,
    kendala: jumlah.kendala ?? 0
  }
}

/**
 * Tooltip ikon tray. Yang paling mendesak didahulukan: butuh kamu → kendala → jalan.
 * Tooltip Windows dipotong di 127 karakter, jadi teks ini sengaja pendek.
 */
export function tooltipTray(r: RingkasChat): string {
  if (r.butuh > 0) return `${NAMA_APP} · ${r.butuh} butuh kamu`
  if (r.kendala > 0) return `${NAMA_APP} · ${r.kendala} ada kendala`
  if (r.jalan > 0) return `${NAMA_APP} · ${r.jalan} chat jalan`
  return NAMA_APP
}

/** Baris status di menu tray (bukan tombol). */
export function barisStatusTray(r: RingkasChat): string {
  const bagian: string[] = []
  if (r.jalan > 0) bagian.push(`${r.jalan} jalan`)
  if (r.butuh > 0) bagian.push(`${r.butuh} butuh kamu`)
  if (r.kendala > 0) bagian.push(`${r.kendala} ada kendala`)
  return bagian.length > 0 ? bagian.join(' · ') : 'Tidak ada chat yang sedang jalan'
}

export interface PesanKeluar {
  judul: string
  isi: string
}

/**
 * Pertanyaan sebelum keluar. `null` = tidak perlu tanya, boleh langsung keluar.
 * Hanya chat `jalan` yang diperiksa: `butuh_kamu`/`kendala` memang sudah berhenti menunggu.
 */
export function pesanKeluar(r: RingkasChat): PesanKeluar | null {
  if (r.jalan === 0) return null
  const chat = r.jalan === 1 ? '1 chat' : `${r.jalan} chat`
  return {
    judul: `Keluar ${NAMA_APP}?`,
    isi: `${chat} masih bekerja. Kalau keluar sekarang, pekerjaannya terhenti.`
  }
}
