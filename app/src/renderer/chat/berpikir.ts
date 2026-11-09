/**
 * Lama berpikir untuk balon thinking (B15). Dihitung dari timestamp event yang tersimpan:
 * durasi satu "giliran berpikir" = dari event thinking pertama sampai event berikutnya yang
 * bukan thinking (teks / tool / hasil). Semua fungsi murni.
 */
import type { EventChat } from '@shared/tipe'
import { waktuEventKeMs } from './kutipan'

/**
 * Peta id event thinking → lama berpikirnya (detik, bulat). Event thinking yang berurutan
 * (satu rentetan berpikir) sama-sama dapat durasi rentetan itu.
 */
export function durasiBerpikir(events: readonly EventChat[]): Map<number, number> {
  const hasil = new Map<number, number>()
  let mulai: number | null = null
  // Id thinking event yang menunggu durasi (satu rentetan).
  const tertunda: number[] = []
  const tutup = (idAkhir: number): void => {
    if (mulai === null) return
    const akhir = waktuEventKeMs(events[idAkhir]?.waktu ?? '')
    if (akhir !== null && akhir >= mulai) {
      const detik = Math.round((akhir - mulai) / 1000)
      // Isi semua thinking event sejak mulai dengan durasi yang sama.
      for (const id of tertunda) hasil.set(id, detik)
    }
    tertunda.length = 0
    mulai = null
  }
  events.forEach((e, i) => {
    const jenis = e.jenis
    if (jenis === 'thinking') {
      if (mulai === null) mulai = waktuEventKeMs(e.waktu)
      tertunda.push(e.id)
      return
    }
    // Rentetan berpikir berhenti begitu ada event percakapan lain yang tersimpan.
    if (mulai !== null && jenis !== 'stream' && jenis !== 'kuota' && jenis !== 'suntikan') {
      tutup(i)
    }
  })
  // Berpikir di ujung riwayat tanpa event penutup: durasinya tidak diketahui, biarkan kosong.
  return hasil
}

/** Detik → teks pendek: `12 dtk`, `1,2 mnt`. Kosong untuk nilai aneh. */
export function teksLama(detik: number): string {
  if (!Number.isFinite(detik) || detik < 0) return ''
  if (detik < 60) return `${detik} dtk`
  return `${(detik / 60).toFixed(1).replace('.', ',')} mnt`
}
