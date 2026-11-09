/**
 * Format hasil WebSearch / WebFetch (B18): keluaran mentah CLI diurai jadi daftar poin ringkas
 * / kutipan sumber supaya kartunya enak dibaca. Isi mentah tetap tersedia di lipatan kartu.
 * Semua fungsi murni; parser sengaja longgar — kalau bentuknya tak dikenali, kartu tetap
 * menampilkan isi mentah.
 */

/** Satu hasil pencarian web (WebSearch) atau kutipan halaman (WebFetch). */
export interface HasilWeb {
  judul: string
  /** Domain atau URL sumber; `''` kalau tidak ada. */
  sumber: string
  /** Ringkasan / potongan isi; `''` kalau tidak ada. */
  kutipan: string
}

/** Pertanyaan yang dikirim ke WebFetch (`null` kalau alatnya bukan WebFetch atau kosong). */
export function kueriFetch(masukan: Record<string, unknown>): string | null {
  const q = masukan.prompt ?? masukan.query
  return typeof q === 'string' && q.trim() !== '' ? q.trim() : null
}

/**
 * Keluaran WebSearch CLI berbentuk kira-kira:
 *   Found 3 results:\n1. Judul\n   URL: https://…\n   Snippet: …
 * Diurai jadi daftar HasilWeb; bentuk tak dikenali → `null` (kartu pakai isi mentah).
 */
export function uraiHasilCarian(keluaran: string): HasilWeb[] | null {
  const baris = keluaran
    .split('\n')
    .map((b) => b.trim())
    .filter((b) => b !== '')
  if (baris.length === 0) return null
  const hasil: HasilWeb[] = []
  let sekarang: HasilWeb | null = null
  for (const b of baris) {
    // Awal hasil baru: "1. Judul" (nomor di depan).
    const mulai = /^(\d+)[.)]\s+(.+)$/.exec(b)
    if (mulai) {
      if (sekarang !== null) hasil.push(sekarang)
      sekarang = { judul: mulai[2], sumber: '', kutipan: '' }
      continue
    }
    if (sekarang === null) {
      // Baris pembuka ("Found N results:") sebelum hasil pertama: dilewati. Kalau sampai
      // habis tidak ada satu pun daftar bernomor, bentuknya dianggap tak dikenal.
      continue
    }
    if (/^url:\s*/i.test(b)) {
      sekarang.sumber = b.replace(/^url:\s*/i, '')
    } else if (/^snippet:\s*/i.test(b)) {
      sekarang.kutipan = b.replace(/^snippet:\s*/i, '')
    } else if (sekarang.kutipan === '') {
      sekarang.kutipan = b
    } else {
      sekarang.kutipan += ` ${b}`
    }
  }
  if (sekarang !== null) hasil.push(sekarang)
  return hasil.length > 0 ? hasil : null
}

/**
 * Keluaran WebFetch biasanya potongan markdown halaman. Ambil judul pertama (`# …`),
 * lalu 2 paragraf pertama sebagai kutipan. `null` kalau isi terlalu pendek / tak berbentuk.
 */
export function uraiHalaman(keluaran: string): HasilWeb | null {
  const bersih = keluaran.trim()
  if (bersih === '') return null
  const baris = bersih.split('\n')
  let judul = ''
  const paragraf: string[] = []
  let sekarang = ''
  for (const b of baris) {
    const judulBaris = /^#{1,4}\s+(.+)$/.exec(b.trim())
    if (judulBaris && judul === '') {
      judul = judulBaris[1].trim()
      continue
    }
    if (b.trim() === '') {
      if (sekarang !== '') {
        paragraf.push(sekarang.trim())
        sekarang = ''
        if (paragraf.length >= 2) break
      }
      continue
    }
    // Lewati garis tabel / pemisah / tautan polos di awal.
    if (/^[-|>]|^\[.*\]:|^https?:\/\//.test(b.trim())) continue
    sekarang += (sekarang === '' ? '' : ' ') + b.trim()
  }
  if (sekarang !== '' && paragraf.length < 2) paragraf.push(sekarang.trim())
  const kutipan = paragraf.join('\n').trim()
  if (judul === '' && kutipan === '') return null
  return { judul, sumber: '', kutipan: potong(kutipan, 600) }
}

function potong(teks: string, batas: number): string {
  return teks.length > batas ? `${teks.slice(0, batas - 1)}…` : teks
}

/** Domain pendek dari URL untuk label sumber; bukan URL → apa adanya. */
export function domainDari(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
