/**
 * Waktu & durasi kerja satu chat (B06, T-133).
 * Fungsi murni: hanya membaca daftar event, tidak menyentuh React atau DOM.
 *
 * Durasi dihitung per giliran: satu giliran dimulai dari event `pesan_user` dan berakhir
 * tepat sebelum `pesan_user` berikutnya (atau di akhir riwayat). Durasi giliran = jarak
 * waktu event pertama → terakhir di giliran itu, lalu semua dijumlahkan. Jeda santai
 * antar giliran tidak ikut dihitung, jadi angkanya makin jujur untuk chat yang panjang.
 */
import type { EventChat } from '@shared/tipe'
import { waktuEventKeMs } from './kutipan'

export interface InfoWaktuChat {
  /** Waktu (ms) event pertama yang punya catatan waktu; `null` bila belum ada data. */
  mulai: number | null
  /** Total durasi kerja (ms), hasil penjumlahan durasi tiap giliran; `null` bila tak bisa dihitung. */
  durasi: number | null
  /** Jumlah giliran yang sempat diukur waktunya. */
  giliran: number
}

/** Waktu & durasi kerja dari event yang sudah dimuat. */
export function waktuKerjaChat(events: readonly EventChat[]): InfoWaktuChat {
  let mulai: number | null = null
  let total = 0
  let giliran = 0

  // Batas awal & akhir giliran yang sedang berjalan (ms). `null` = belum ketemu.
  let awalGiliran: number | null = null
  let akhirGiliran: number | null = null

  const tutupGiliran = (): void => {
    if (awalGiliran !== null && akhirGiliran !== null && akhirGiliran >= awalGiliran) {
      total += akhirGiliran - awalGiliran
      giliran++
    }
    awalGiliran = null
    akhirGiliran = null
  }

  for (const e of events) {
    const ms = waktuEventKeMs(e.waktu)
    if (ms === null) continue
    if (mulai === null) mulai = ms
    if (e.jenis === 'pesan_user') {
      // Giliran sebelumnya selesai; giliran baru dimulai di event ini.
      tutupGiliran()
      awalGiliran = ms
      akhirGiliran = ms
      continue
    }
    if (awalGiliran !== null) akhirGiliran = Math.max(akhirGiliran ?? ms, ms)
  }
  tutupGiliran()

  return { mulai, durasi: giliran > 0 ? total : null, giliran }
}

/** Durasi dalam bahasa manusia: "45d", "2m 34d", atau "1j 5m". */
export function labelDurasi(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0d'
  const detik = Math.floor(ms / 1000)
  const menit = Math.floor(detik / 60)
  const jam = Math.floor(menit / 60)
  const s = detik % 60
  const m = menit % 60
  if (jam > 0) return m > 0 ? `${jam}j ${m}m` : `${jam}j`
  if (menit > 0) return s > 0 ? `${menit}m ${s}d` : `${menit}m`
  return `${detik}d`
}

/** Jam singkat "09.12" untuk chip waktu mulai. */
export function labelJam(ms: number): string {
  const d = new Date(ms)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}.${mm}`
}
