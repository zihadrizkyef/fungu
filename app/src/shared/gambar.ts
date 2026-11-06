/**
 * Aturan gambar di jawaban agent (T-081). Murni, tanpa `node:path` dan tanpa Electron:
 * dipakai renderer (memutuskan sumber mana yang boleh tampil) dan main (memeriksa isi
 * sebelum menulis ke disk). Aturan lengkap ada di KEPUTUSAN K-37.
 */

/** Batas ukuran satu gambar yang mau ditampilkan atau diunduh (32 MB). */
export const BATAS_GAMBAR_BYTES = 32 * 1024 * 1024

/**
 * Batas panjang teks sumber gambar yang diterima kanal IPC. Data URL memakai base64
 * (≈ 4/3 ukuran asli) dan masih menyisakan ruang untuk awalan `data:image/png;base64,`.
 */
export const BATAS_SUMBER_GAMBAR = Math.ceil((BATAS_GAMBAR_BYTES * 4) / 3) + 1024

/** Ekstensi berkas gambar yang dikenali (huruf kecil, tanpa titik). */
export const EKSTENSI_GAMBAR = [
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'svg',
  'avif',
  'ico'
] as const

/** Jenis MIME → ekstensi berkas. Hanya jenis gambar, jadi teks/HTML tidak ikut tersimpan. */
const MIME_KE_EKSTENSI: Record<string, string> = {
  'image/png': 'png',
  'image/apng': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico'
}

/** Ekstensi gambar dari jenis MIME; `null` kalau bukan gambar yang dikenal. */
export function ekstensiDariMime(mime: string): string | null {
  return MIME_KE_EKSTENSI[mime.trim().toLowerCase()] ?? null
}

/** Jenis MIME dari ekstensi berkas (tanpa titik); `null` kalau bukan gambar. */
export function mimeDariEkstensi(ekstensi: string): string | null {
  const cari = ekstensi.trim().toLowerCase().replace(/^\./, '')
  for (const [mime, ext] of Object.entries(MIME_KE_EKSTENSI)) {
    if (ext === cari) return mime
  }
  return null
}

/** Ekstensi gambar di ujung path (`C:\a\shot.PNG` → `png`); `null` kalau bukan gambar. */
export function ekstensiGambarDariJalur(jalur: string): string | null {
  const cocok = /\.([a-zA-Z0-9]+)$/.exec(jalur.trim())
  if (cocok === null) return null
  const ext = cocok[1]!.toLowerCase()
  return (EKSTENSI_GAMBAR as readonly string[]).includes(ext) ? ext : null
}

/** Path drive Windows (`C:/a/b.png`), dipakai untuk membedakannya dari skema URL. */
const DRIVE = /^[a-zA-Z]:[\\/]/

/**
 * Path dari URL `file://` (`file:///C:/a/b.png` → `C:/a/b.png`).
 * Dipakai renderer (mengubah `src` jadi URL yang bisa dimuat) dan main (mengembalikannya
 * jadi path sebelum diperiksa folder kerjanya).
 */
export function jalurDariUrlFile(url: string): string {
  let sisa = url.trim().replace(/^file:\/\//i, '')
  // `file://localhost/C:/…` — host yang bukan nama drive dibuang.
  if (!DRIVE.test(sisa) && !sisa.startsWith('/')) {
    const garis = sisa.indexOf('/')
    sisa = garis === -1 ? '' : sisa.slice(garis)
  }
  try {
    sisa = decodeURIComponent(sisa)
  } catch {
    // Encoding rusak: biarkan apa adanya.
  }
  const tanpaGaris = sisa.startsWith('/') ? sisa.slice(1) : sisa
  return DRIVE.test(tanpaGaris) ? tanpaGaris : sisa
}

/** Isi `data:` URL gambar yang sudah diurai: jenis MIME + isi base64 mentah. */
export interface DataUrlGambar {
  mime: string
  base64: string
}

/** Pola `data:image/png;base64,…` (parameter lain seperti `;charset=` ikut diterima). */
const DATA_URL = /^data:([a-zA-Z0-9.+-]+\/[a-zA-Z0-9.+-]+)((?:;[^,;]*)*),(.*)$/s

/**
 * Urai `data:` URL gambar. `null` untuk data URL yang bukan gambar, data URL tanpa
 * base64, atau teks yang bukan data URL sama sekali.
 */
export function bacaDataUrlGambar(teks: string): DataUrlGambar | null {
  const isi = teks.trim()
  if (!isi.toLowerCase().startsWith('data:')) return null
  const cocok = DATA_URL.exec(isi)
  if (cocok === null) return null
  const mime = cocok[1]!.toLowerCase()
  if (!mime.startsWith('image/')) return null
  const parameter = cocok[2] ?? ''
  if (!/;base64$/i.test(parameter)) return null
  const base64 = cocok[3]!.replace(/\s+/g, '')
  if (base64 === '') return null
  return { mime, base64 }
}

/** Nama berkas cadangan kalau usulan user kosong setelah dibersihkan. */
export const NAMA_GAMBAR_CADANGAN = 'fungu-gambar'

/** Karakter yang tidak boleh ada di nama berkas Windows. */
const TERLARANG_NAMA = '<>:"|?*'

/**
 * Buang karakter yang tidak sah di nama berkas (termasuk karakter kendali).
 * Ditulis sebagai penyaring per huruf, bukan regex rentang `\u0000-\u001f`, supaya
 * aturannya gamblang dibaca.
 */
function buangKarakterTerlarang(teks: string): string {
  let hasil = ''
  for (const huruf of teks) {
    const kode = huruf.codePointAt(0) ?? 0
    if (kode < 0x20 || TERLARANG_NAMA.includes(huruf)) continue
    hasil += huruf
  }
  return hasil
}

/** Nama berkas usulan yang aman ditulis ke disk, mis. `tangkapan layar.png`. */
export function rapikanNamaGambar(nama: unknown, ekstensi: string): string {
  const mentah = typeof nama === 'string' ? nama.trim() : ''
  // Hanya nama berkas: buang folder mana pun yang ikut terkirim.
  const bagian = mentah.split(/[\\/]/)
  const dasarMentah = bagian[bagian.length - 1] ?? ''
  const bersih = buangKarakterTerlarang(dasarMentah)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
  const dasar = bersih === '' ? NAMA_GAMBAR_CADANGAN : bersih
  const sudahGambar = ekstensiGambarDariJalur(dasar) !== null
  return sudahGambar ? dasar : `${dasar.replace(/\.+$/, '')}.${ekstensi}`
}
