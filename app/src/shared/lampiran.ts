/**
 * Lampiran pesan di panel chat (T-103): batas ukuran, nama berkas yang aman, dan bentuk data
 * yang mengalir renderer → main. Murni, dipakai kedua sisi.
 */

/** Batas ukuran satu lampiran sebelum dikirim (12 MB, sama seperti semangat batas gambar T-081). */
export const BATAS_LAMPIRAN_BYTES = 12 * 1024 * 1024

/** Paling banyak lampiran dalam satu pesan. */
export const BATAS_JUMLAH_LAMPIRAN = 10

/** Batas data URL thumbnail yang boleh ikut tersimpan di riwayat chat. */
export const BATAS_THUMB = 400 * 1024

/** Batas ukuran berkas teks yang isinya ditempel ke pesan untuk agent. */
export const BATAS_TEKS_INLINE = 32 * 1024

/** Jenis gambar yang bisa dilihat model langsung (bukan sekadar berkas yang dibaca alat). */
export const MIME_GAMBAR_MODEL: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp'
]

/** Satu lampiran seperti dikirim renderer: isi base64 tanpa awalan `data:`. */
export interface LampiranMasuk {
  nama: string
  mime: string
  /** Isi berkas sebagai base64 (tanpa `data:…;base64,`). */
  data: string
  /** Thumbnail kecil untuk riwayat chat; `null` = tidak ada pratinjau. */
  thumb?: string | null
}

/** Lampiran yang sudah disimpan main; ini yang dicatat di event `pesan_user`. */
export interface LampiranMeta {
  nama: string
  mime: string
  ukuran: number
  /** Path lengkap di folder data Fungu; `null` bila penyimpanan gagal. */
  jalur: string | null
  /** `true` = dikirim ke model sebagai gambar, bukan hanya berkas. */
  gambar: boolean
  /** Data URL thumbnail (hanya gambar); `null` kalau tidak ada. */
  thumb: string | null
}

/** Satu gambar yang dikirim ke model sebagai blok `image` (base64 murni). */
export interface GambarPesan {
  mime: string
  data: string
}

/** Keterangan tambahan satu pesan user yang ikut ke adapter, bukan bagian opsi proses. */
export interface SisaPesan {
  gambar?: GambarPesan[]
  lampiran?: LampiranMeta[]
  /** Teks asli ketikan user (tanpa isi lampiran), untuk balon di panel chat. */
  teksTampil?: string
}

/** Ukuran byte isi base64. */
export function ukuranDariBase64(data: string): number {
  const bersih = data.replace(/\s+/g, '')
  if (bersih === '') return 0
  const pad = bersih.endsWith('==') ? 2 : bersih.endsWith('=') ? 1 : 0
  return Math.floor((bersih.length * 3) / 4) - pad
}

/** `true` bila lampiran ini bisa dikirim sebagai blok gambar ke model. */
export function gambarKeModel(mime: string): boolean {
  return MIME_GAMBAR_MODEL.includes(mime.trim().toLowerCase())
}

/** Karakter yang tidak boleh ada di nama berkas Windows. */
const TERLARANG_NAMA = '<>:"|?*'

function buangKarakterTerlarang(teks: string): string {
  let hasil = ''
  for (const huruf of teks) {
    const kode = huruf.codePointAt(0) ?? 0
    if (kode < 0x20 || TERLARANG_NAMA.includes(huruf)) continue
    hasil += huruf
  }
  return hasil
}

/** Ekstensi bawaan untuk beberapa jenis yang sering dilampirkan. */
const EKSTENSI_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
  'application/json': 'json',
  'application/pdf': 'pdf',
  'application/zip': 'zip'
}

/** Panjang maksimum nama berkas lampiran (termasuk ekstensi). */
export const BATAS_NAMA_LAMPIRAN = 80

/**
 * Nama berkas yang aman ditulis ke disk: tanpa folder, tanpa karakter terlarang, maksimal
 * 80 huruf (termasuk ekstensi), dan selalu punya ekstensi (dari nama aslinya atau jenis MIME).
 */
export function namaLampiranAman(nama: unknown, mime: string): string {
  const mentah = typeof nama === 'string' ? nama.trim() : ''
  const bagian = mentah.split(/[\\/]/)
  const dasarMentah = bagian[bagian.length - 1] ?? ''
  const bersih = buangKarakterTerlarang(dasarMentah).replace(/\s+/g, ' ').trim().replace(/^\.+/, '')
  const jenis = mime.trim().toLowerCase()
  const adaEkstensi = /\.([a-zA-Z0-9]{1,8})$/.exec(bersih) !== null
  const denganEkstensi = adaEkstensi
    ? bersih
    : `${bersih.replace(/\.+$/, '') || 'lampiran'}.${EKSTENSI_MIME[jenis] ?? 'bin'}`
  // Potong batangnya, bukan ekstensinya, supaya berkas tetap dikenali jenisnya.
  const ekstensi = /(\.[a-zA-Z0-9]{1,8})$/.exec(denganEkstensi)?.[0] ?? ''
  const batang = denganEkstensi.slice(0, denganEkstensi.length - ekstensi.length)
  const sisa = Math.max(1, BATAS_NAMA_LAMPIRAN - ekstensi.length)
  return `${batang.slice(0, sisa) || 'lampiran'}${ekstensi}`
}

/** Thumbnail yang sah: data URL gambar dan tidak kebesaran; selain itu `null`. */
export function thumbSah(nilai: unknown): string | null {
  if (typeof nilai !== 'string') return null
  const teks = nilai.trim()
  if (!teks.startsWith('data:image/')) return null
  if (teks.length > BATAS_THUMB) return null
  if (!/;base64,/i.test(teks)) return null
  return teks
}

/** Isi berkas terlihat seperti teks biasa (tanpa byte nol, UTF-8 sah). */
export function terlihatTeks(isi: Uint8Array): boolean {
  if (isi.includes(0)) return false
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(isi)
    return true
  } catch {
    return false
  }
}
