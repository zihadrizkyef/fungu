/** Pemformat dan hitungan pemakaian untuk kartu, panel chat, dan chip kuota (T-051). Murni, tanpa DOM. */
import type { JendelaKuota, KuotaClaude, PemakaianNode } from '@shared/tipe'

/** Pemakaian yang ditampilkan di satu kartu; grup = jumlah seluruh cabang di bawahnya. */
export interface PemakaianKartu {
  biaya: number
  token: number
  biayaHariIni: number
}

const dua = (n: number): string =>
  n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** `$0,42`. Biaya di bawah satu sen ditulis `<$0,01` supaya tidak terlihat seperti nol. */
export function formatUsd(usd: number): string {
  if (usd <= 0) return '$0,00'
  if (usd < 0.01) return '<$0,01'
  return `$${dua(usd)}`
}

/** `850`, `12,4rb`, `124rb`, `1,2jt`. */
export function formatToken(token: number): string {
  if (token < 1000) return String(Math.round(token))
  if (token < 1_000_000) {
    const rb = token / 1000
    return `${rb >= 100 ? Math.round(rb).toLocaleString('id-ID') : rb.toLocaleString('id-ID', { maximumFractionDigits: 1 })}rb`
  }
  return `${(token / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt`
}

/** Jumlahkan pemakaian beberapa kartu; null bila semuanya tidak punya pemakaian. */
export function jumlahkanPemakaian(
  daftar: ReadonlyArray<PemakaianKartu | null>
): PemakaianKartu | null {
  const ada = daftar.filter((p): p is PemakaianKartu => p !== null)
  if (ada.length === 0) return null
  return ada.reduce((total, p) => ({
    biaya: total.biaya + p.biaya,
    token: total.token + p.token,
    biayaHariIni: total.biayaHariIni + p.biayaHariIni
  }))
}

/** Pemakaian satu chat dari ringkasan main; null bila belum ada. */
export function pemakaianKartu(p: PemakaianNode | undefined): PemakaianKartu | null {
  return p && (p.biaya > 0 || p.token > 0)
    ? { biaya: p.biaya, token: p.token, biayaHariIni: p.biayaHariIni }
    : null
}

export type LevelKuota = 'aman' | 'hati' | 'habis'

/** Hijau < 80%, kuning ≥ 80%, merah bila habis (status `rejected` atau 100%). */
export function levelKuota(persen: number, status: string): LevelKuota {
  if (status === 'rejected' || persen >= 100) return 'habis'
  return persen >= 80 ? 'hati' : 'aman'
}

/** Jendela kuota yang paling menentukan: yang pemakaiannya paling tinggi. */
export function jendelaUtama(
  kuota: KuotaClaude
): { nama: '5 jam' | '7 hari'; j: JendelaKuota } | null {
  const lima = kuota.limaJam ? { nama: '5 jam' as const, j: kuota.limaJam } : null
  const tujuh = kuota.tujuhHari ? { nama: '7 hari' as const, j: kuota.tujuhHari } : null
  if (lima && tujuh) return tujuh.j.persen > lima.j.persen ? tujuh : lima
  return lima ?? tujuh
}

const dua2 = (n: number): string => String(n).padStart(2, '0')

/** `reset 14.30` pada hari yang sama, `reset Sen 14.30` bila lain hari, tanpa jam bila tidak diketahui. */
export function labelReset(resetIso: string | null, sekarang: Date = new Date()): string {
  if (!resetIso) return ''
  const d = new Date(resetIso)
  if (Number.isNaN(d.getTime())) return ''
  const jam = `${dua2(d.getHours())}.${dua2(d.getMinutes())}`
  if (d.toDateString() === sekarang.toDateString()) return `reset ${jam}`
  const hari = d.toLocaleDateString('id-ID', { weekday: 'short' })
  return `reset ${hari} ${jam}`
}

/** `1 jam 12 menit lagi`, `45 menit lagi`, `sebentar lagi`; kosong bila sudah lewat atau tidak diketahui. */
export function sisaWaktu(resetIso: string | null, sekarang: Date = new Date()): string {
  if (!resetIso) return ''
  const ms = new Date(resetIso).getTime() - sekarang.getTime()
  if (Number.isNaN(ms) || ms <= 0) return ''
  const menit = Math.round(ms / 60_000)
  if (menit < 1) return 'sebentar lagi'
  const hari = Math.floor(menit / 1440)
  const jam = Math.floor((menit % 1440) / 60)
  const sisa = menit % 60
  if (hari > 0) return `${hari} hari${jam > 0 ? ` ${jam} jam` : ''} lagi`
  if (jam > 0) return `${jam} jam${sisa > 0 ? ` ${sisa} menit` : ''} lagi`
  return `${sisa} menit lagi`
}
