/**
 * Keadaan jendela utama yang diingat antar sesi (T-116): posisi, ukuran, dan maksimal.
 *
 * Disimpan sebagai JSON kecil di `<userData>/jendela.json`, pola yang sama dengan
 * `folder-terakhir.json`. Modul ini murni (tanpa `electron`) supaya bisa diuji:
 * pemasangannya ada di `pasang.ts`.
 *
 * Saat dibuka, keadaan lama dirapikan dulu terhadap layar yang ada sekarang. Kalau jendela
 * terakhir ada di monitor yang sudah dicabut, jangan sampai Fungu terbuka di luar layar —
 * lebih baik pakai ukuran bawaan di tengah layar utama.
 */
import { readFileSync, writeFileSync } from 'node:fs'

/** Keadaan yang disimpan ke berkas. */
export interface KeadaanJendela {
  x: number
  y: number
  lebar: number
  tinggi: number
  maksimal: boolean
}

/** Area kerja satu layar (sudah dikurangi taskbar). Bisa bernilai negatif di monitor kiri/atas. */
export interface AreaLayar {
  x: number
  y: number
  lebar: number
  tinggi: number
}

/** Batas jendela yang dipakai saat membuka; `null` = ukuran bawaan, Electron menengahkan sendiri. */
export interface BatasJendela {
  x: number
  y: number
  lebar: number
  tinggi: number
}

export interface KeadaanTerpakai {
  batas: BatasJendela | null
  maksimal: boolean
}

export interface UkuranMinimum {
  lebar: number
  tinggi: number
}

/** Windows menaruh jendela yang di-minimize di koordinat ini (tidak boleh diingat). */
const POSISI_MINIMIZE_WINDOWS = -30_000

/** Minimal bagian jendela yang harus masih menempel di sebuah layar supaya dianggap "layar yang sama". */
const SISA_TERLIHAT = 40

const angka = (nilai: unknown): number | null =>
  typeof nilai === 'number' && Number.isFinite(nilai) ? nilai : null

/** Baca keadaan dari berkas. Berkas tidak ada / rusak / isinya aneh = tidak ada keadaan. */
export function bacaKeadaan(jalur: string): KeadaanJendela | null {
  let isi: unknown
  try {
    isi = JSON.parse(readFileSync(jalur, 'utf8'))
  } catch {
    return null
  }
  if (typeof isi !== 'object' || isi === null) return null
  const { x, y, lebar, tinggi, maksimal } = isi as Record<string, unknown>
  const nilai = { x: angka(x), y: angka(y), lebar: angka(lebar), tinggi: angka(tinggi) }
  if (nilai.x === null || nilai.y === null || nilai.lebar === null || nilai.tinggi === null) {
    return null
  }
  if (nilai.lebar <= 0 || nilai.tinggi <= 0) return null
  return {
    ...(nilai as { x: number; y: number; lebar: number; tinggi: number }),
    maksimal: maksimal === true
  }
}

/** Tulis keadaan ke berkas. Galat tidak dilempar: gagal diingat tidak boleh mengganggu aplikasi. */
export function tulisKeadaan(jalur: string, keadaan: KeadaanJendela): void {
  try {
    writeFileSync(jalur, JSON.stringify(keadaan), 'utf8')
  } catch {
    // Diam saja, sama seperti folder-terakhir.json.
  }
}

/** Bagian `kotak` yang berada di dalam `area`. */
function tumpang(kotak: BatasJendela, area: AreaLayar): { lebar: number; tinggi: number } {
  const lebar = Math.min(kotak.x + kotak.lebar, area.x + area.lebar) - Math.max(kotak.x, area.x)
  const tinggi = Math.min(kotak.y + kotak.tinggi, area.y + area.tinggi) - Math.max(kotak.y, area.y)
  return { lebar: Math.max(0, lebar), tinggi: Math.max(0, tinggi) }
}

/**
 * Ubah keadaan tersimpan jadi batas yang aman dipakai sekarang.
 *
 * - Tidak ada keadaan, atau jendela terakhir tidak lagi menempel di layar mana pun → `null`,
 *   artinya pakai ukuran bawaan dan biarkan Electron menengahkan.
 * - Layar mengecil / resolusi turun → ukuran dipotong ke ukuran area kerja.
 * - Jendela tergeser keluar layar → ditarik kembali supaya seluruh badannya terlihat.
 */
export function rapikanKeadaan(
  keadaan: KeadaanJendela | null,
  layar: readonly AreaLayar[],
  minimum: UkuranMinimum
): KeadaanTerpakai {
  if (!keadaan || layar.length === 0) return { batas: null, maksimal: false }
  const maksimal = keadaan.maksimal === true

  // Posisi jendela yang di-minimize bukan posisi sungguhan; buang.
  if (keadaan.x <= POSISI_MINIMIZE_WINDOWS || keadaan.y <= POSISI_MINIMIZE_WINDOWS) {
    return { batas: null, maksimal }
  }

  const kotak: BatasJendela = {
    x: Math.round(keadaan.x),
    y: Math.round(keadaan.y),
    lebar: Math.round(keadaan.lebar),
    tinggi: Math.round(keadaan.tinggi)
  }
  if (kotak.lebar <= 0 || kotak.tinggi <= 0) return { batas: null, maksimal }

  // Layar yang paling banyak tertutup jendela = layar tempat jendela terakhir berada.
  let terpilih: AreaLayar | null = null
  let luasTerbaik = 0
  for (const area of layar) {
    const bagian = tumpang(kotak, area)
    if (bagian.lebar < SISA_TERLIHAT || bagian.tinggi < SISA_TERLIHAT) continue
    const luas = bagian.lebar * bagian.tinggi
    if (luas > luasTerbaik) {
      luasTerbaik = luas
      terpilih = area
    }
  }
  if (!terpilih) return { batas: null, maksimal }

  // Jangan lebih kecil dari batas minimum jendela, jangan lebih besar dari layarnya.
  const lebar = Math.max(minimum.lebar, Math.min(kotak.lebar, terpilih.lebar))
  const tinggi = Math.max(minimum.tinggi, Math.min(kotak.tinggi, terpilih.tinggi))
  const x = Math.min(Math.max(kotak.x, terpilih.x), terpilih.x + terpilih.lebar - lebar)
  const y = Math.min(Math.max(kotak.y, terpilih.y), terpilih.y + terpilih.tinggi - tinggi)

  return { batas: { x, y, lebar, tinggi }, maksimal }
}
