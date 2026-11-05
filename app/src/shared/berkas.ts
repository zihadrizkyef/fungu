/**
 * Aturan tautan berkas di jawaban agent (T-082). Murni, tanpa `node:path`: dipakai renderer
 * untuk mengenali tautan (dan menandai yang di luar folder kerja) dan main untuk memastikan
 * path tetap berada di dalam folder kerja chat. Aturan path lengkap ada di KEPUTUSAN K-36.
 */

export interface TautanBerkas {
  /** Path apa adanya setelah dibersihkan, mis. `src/main/index.ts` atau `C:\proyek\a.ts`. */
  path: string
  /** Nomor baris kalau ada (`:12` atau `#L12`); `null` kalau tidak disebut. */
  baris: number | null
}

/** Batas nomor baris yang masuk akal; di luar ini dianggap bukan nomor baris. */
export const BATAS_BARIS = 1_000_000

/** Panjang path paling banyak yang mau dibuka; lebih dari ini hampir pasti bukan path. */
export const BATAS_PANJANG_PATH = 1_000

/** Skema URL (`http:`, `mailto:`, `fungu:`), tapi bukan drive Windows (`C:`). */
const SKEMA = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const DRIVE = /^[a-zA-Z]:[\\/]/
/**
 * Karakter yang tidak mungkin ada di path yang sah (dan penanda HTML). Spasi sengaja
 * dibiarkan: folder Windows sering punya spasi; teks acak disaring lewat mode `ketat`.
 */
const TERLARANG = /[<>"|?*]/

/** Teks yang mengandung karakter kendali (NUL dsb.) tidak pernah path yang sah. */
function adaKendali(teks: string): boolean {
  for (const huruf of teks) {
    const kode = huruf.codePointAt(0) ?? 0
    if (kode < 0x20 || kode === 0x7f) return true
  }
  return false
}

/** Nomor baris dari teks angka; di luar batas atau bukan angka → `null`. */
export function keNomorBaris(nilai: unknown): number | null {
  const angka = typeof nilai === 'string' ? Number(nilai) : nilai
  if (typeof angka !== 'number' || !Number.isInteger(angka)) return null
  return angka >= 1 && angka <= BATAS_BARIS ? angka : null
}

/** Pisahkan `:12`, `:12:5`, atau `#L12` dari ujung path. */
function pisahBaris(teks: string): { path: string; baris: number | null } {
  const pagar = /#L(\d+)(?:C\d+)?$/i.exec(teks)
  if (pagar) return { path: teks.slice(0, pagar.index), baris: keNomorBaris(pagar[1]) }
  const titikDua = /:(\d+)(?::\d+)?$/.exec(teks)
  if (titikDua) return { path: teks.slice(0, titikDua.index), baris: keNomorBaris(titikDua[1]) }
  return { path: teks, baris: null }
}

/**
 * Baca `href` tautan: kalau isinya path berkas, kembalikan path + nomor barisnya.
 * `null` untuk tautan biasa (http/https/mailto), jangkar `#…`, nama berkas tanpa folder
 * (`README.md` — terlalu mudah salah tebak), dan teks yang bukan path.
 *
 * `opsi.ketat` dipakai untuk teks kode sebaris (`` `src/a.ts` ``): di sana apa pun bisa
 * muncul, jadi nama berkasnya harus jelas (ada titik atau nomor baris).
 */
export function bacaTautanBerkas(
  nilai: unknown,
  opsi: { ketat?: boolean } = {}
): TautanBerkas | null {
  if (typeof nilai !== 'string') return null
  let teks = nilai.trim()
  // Bentuk autolink `<C:\proyek\a.ts>`.
  if (teks.startsWith('<') && teks.endsWith('>')) teks = teks.slice(1, -1).trim()
  if (teks === '') return null
  // Markdown kadang menulis spasi sebagai %20.
  try {
    teks = decodeURIComponent(teks)
  } catch {
    // Bukan encoding yang sah: biarkan apa adanya.
  }
  const { path: mentah, baris } = pisahBaris(teks)
  const jalur = mentah.trim()
  if (jalur === '' || jalur.length > BATAS_PANJANG_PATH) return null
  if (jalur.endsWith('/') || jalur.endsWith('\\')) return null
  if (SKEMA.test(jalur) && !DRIVE.test(jalur)) return null
  if (jalur.includes('://')) return null
  if (TERLARANG.test(jalur) || adaKendali(jalur)) return null

  const mutlak = DRIVE.test(jalur) || jalur.startsWith('/') || jalur.startsWith('\\')
  // Path relatif harus jelas berisi folder: `src/a.ts`, bukan `a.ts`.
  if (!mutlak && !/[\\/]/.test(jalur)) return null
  const bagian = jalur.split(/[\\/]/)
  const nama = bagian[bagian.length - 1] ?? ''
  if (nama === '' || nama === '.' || nama === '..') return null
  if (opsi.ketat === true && baris === null && !nama.includes('.')) return null
  return { path: jalur, baris }
}

/** Bentuk baku untuk membandingkan: pemisah `/`, akhiran pemisah dibuang, drive huruf kecil. */
function baku(jalur: string): string {
  const s = jalur.trim().replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-zA-Z]:\//.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s
}

/** Windows (dan macOS) tidak membedakan huruf besar/kecil; drive Windows jadi penandanya. */
function pekaHuruf(bentuk: string): boolean {
  return !/^[a-z]:\//.test(bentuk)
}

/**
 * `target` ada di dalam `akar`? Keduanya harus absolut dan sudah diselesaikan
 * (tanpa `..`). `/a/bc` tidak dihitung di dalam `/a/b`.
 */
export function diDalamFolder(akar: string, target: string): boolean {
  const a = baku(akar)
  const t = baku(target)
  if (a === '' || t === '' || a === '/') return false
  if (pekaHuruf(a)) return t === a || t.startsWith(`${a}/`)
  const akarKecil = a.toLowerCase()
  const targetKecil = t.toLowerCase()
  return targetKecil === akarKecil || targetKecil.startsWith(`${akarKecil}/`)
}

/**
 * Selesaikan path (boleh relatif) terhadap `akar` tanpa menyentuh disk — renderer tidak
 * punya `node:path`. Pemisah mengikuti `akar`.
 */
export function gabungJalur(akar: string, jalur: string): string {
  const pemisah = akar.includes('\\') ? '\\' : '/'
  const bersih = jalur.trim().replace(/[\\/]/g, pemisah)
  if (/^[a-zA-Z]:[\\/]/.test(bersih) || bersih.startsWith(pemisah)) return bersih
  const hasil = akar.replace(/[\\/]+$/, '').split(pemisah)
  for (const bagian of bersih.split(pemisah)) {
    if (bagian === '' || bagian === '.') continue
    if (bagian === '..') {
      // Jangan pernah menelan akar (`C:\` atau `/`).
      if (hasil.length > 1) hasil.pop()
      continue
    }
    hasil.push(bagian)
  }
  return hasil.join(pemisah)
}

/** Path relatif/absolut di `jalur` masih di dalam folder kerja `akar`? */
export function diDalamFolderChat(akar: string, jalur: string): boolean {
  return diDalamFolder(akar, gabungJalur(akar, jalur))
}
