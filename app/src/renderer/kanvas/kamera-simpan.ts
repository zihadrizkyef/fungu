/**
 * Kamera kanvas yang diingat antar sesi (T-164): posisi geser + zoom disimpan ke
 * `localStorage`, pola yang sama dengan lebar panel (T-074).
 *
 * Yang disimpan juga ukuran layar kanvas saat itu. Saat dipulihkan, kamera digeser
 * setengah selisih ukuran supaya titik tengah yang dulu dilihat tetap di tengah —
 * sama seperti perilaku saat panel chat dibuka/ditutup (T-100).
 *
 * Fungsi murni; pembacaan/penulisan `localStorage` dilakukan pemanggil.
 */
import { batasiZoom, sesuaikanUkuran, type Kamera } from './gestur'

/** Awalan kunci `localStorage`; tampilan "Semua" memakai awalan saja. */
export const KUNCI_KAMERA = 'fungu:kamera'

/** Kunci kamera per tampilan: akar pakai `fungu:kamera`, tiap grup `fungu:kamera:g<id>`. */
export function kunciKamera(tampilId: number | null): string {
  return tampilId === null ? KUNCI_KAMERA : `${KUNCI_KAMERA}:g${tampilId}`
}

/** Batas nilai wajar; di luar ini berkas dianggap rusak. */
const BATAS = 1_000_000

/** Kamera + ukuran layar kanvas saat disimpan. */
export interface KameraTersimpan extends Kamera {
  /** Lebar layar kanvas (px) saat kamera ini dicatat. */
  w: number
  /** Tinggi layar kanvas (px) saat kamera ini dicatat. */
  h: number
}

const angka = (nilai: unknown): number | null =>
  typeof nilai === 'number' && Number.isFinite(nilai) ? nilai : null

/** Baca kamera dari teks `localStorage`. Rusak / kosong / aneh = `null` (pakai pas-layar). */
export function uraiKamera(mentah: string | null): KameraTersimpan | null {
  if (mentah === null || mentah.trim() === '') return null
  let isi: unknown
  try {
    isi = JSON.parse(mentah)
  } catch {
    return null
  }
  if (typeof isi !== 'object' || isi === null) return null
  const { x, y, k, w, h } = isi as Record<string, unknown>
  const nilai = { x: angka(x), y: angka(y), k: angka(k), w: angka(w), h: angka(h) }
  if (nilai.x === null || nilai.y === null || nilai.k === null) return null
  if (nilai.w === null || nilai.h === null) return null
  if (nilai.k <= 0 || nilai.w <= 0 || nilai.h <= 0) return null
  const { x: kx, y: ky, k: kk, w: kw, h: kh } = nilai
  if (Math.abs(kx) > BATAS || Math.abs(ky) > BATAS) return null
  return { x: kx, y: ky, k: kk, w: kw, h: kh }
}

/** Teks untuk disimpan; angka dibulatkan supaya berkasnya tetap ringkas. */
export function teksKamera(kamera: KameraTersimpan): string {
  return JSON.stringify({
    x: Math.round(kamera.x),
    y: Math.round(kamera.y),
    k: Number(kamera.k.toFixed(4)),
    w: Math.round(kamera.w),
    h: Math.round(kamera.h)
  })
}

/**
 * Kamera tersimpan untuk layar sekaram. Titik tengah yang dulu terlihat tetap di tengah,
 * jadi membuka aplikasi dengan panel chat terbuka / ukuran jendela lain tidak menyasar
 * tempat yang salah. Zoom dijepit ke batas yang sama dengan gestur.
 */
export function kameraUntuk(simpan: KameraTersimpan, layar: { w: number; h: number }): Kamera {
  const kam = sesuaikanUkuran(simpan, { w: simpan.w, h: simpan.h }, layar)
  // Bidang `w`/`h` sengaja tidak ikut keluar: kembaliannya kamera biasa, bukan rekaman.
  return { x: kam.x, y: kam.y, k: batasiZoom(kam.k) }
}
