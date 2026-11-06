/** Tata letak pohon kiri → kanan, diporting dari design/acuan/Fungu Node Tree.html. */
import { LEBAR_KARTU_BAWAAN } from '@shared/konstanta'
import { LABEL_STATUS, type Kartu } from './pohon'
import { hitungBaris, lebarJudul } from './ukur-teks'

export interface Kotak {
  x: number
  y: number
  w: number
  h: number
}

export interface TataLetak {
  /** Posisi tiap kartu, kunci = node.id. */
  kotak: Map<number, Kotak>
  /** Pasangan [id induk, id anak] yang digambar sebagai garis panah. */
  sambungan: Array<[number, number]>
  lebar: number
  tinggi: number
}

const JARAK_X = 80
const JARAK_Y = 18
/** Jarak ekstra setelah setiap cabang paling atas. */
const JARAK_CABANG = 24

interface Ukuran {
  w: number
  h: number
}

/** Setiap kartu grup/chat punya baris bawah: chip folder/pemakaian di kiri, ikon aksi di kanan (T-090). */
export const adaBarisInfo = (kartu: Kartu): boolean => kartu.lainnya === null

/** Perkiraan tinggi bagian-bagian kartu (px). Nama yang panjang turun ke baris baru (T-092). */
const TINGGI_BINGKAI = 20 // padding 2×8 + border 2×2
const TINGGI_BARIS_NAMA = 19
const TINGGI_BARIS_BAWAH = 33 // jarak + baris chip/ikon
const TINGGI_RINGKASAN = 34 // dua baris ringkasan pesan terakhir
const TINGGI_DILIPAT = 160 // grup dilipat memuat pratinjau mini
const LEBAR_HURUF = 8.2 // rata-rata satu huruf tebal 14 px
/** Lebar yang dipakai pill, tombol, dan lencana di baris judul, di samping nama (px). */
export function ruangJudul(kartu: Kartu): number {
  const menu = 24 + 8 // tombol ⋯ (ruangnya selalu disisakan) + celah
  if (kartu.node.jenis === 'chat') {
    const pill = (LABEL_STATUS[kartu.status ?? 'nunggu'] ?? '').length * 6.3 + 16
    return pill + 8 + menu
  }
  const lencana = Object.values(kartu.hitung).filter(Boolean).length * 24
  const lipat = kartu.node.parent_id !== null && (kartu.dilipat || kartu.anak.length > 0) ? 32 : 0
  return menu + lencana + lipat + (kartu.beres > 0 ? 54 : 0)
}

/** Jumlah baris yang dibutuhkan nama di lebar kartu `w`. */
export function barisNama(kartu: Kartu, w: number): number {
  const ruang = w - 28 - ruangJudul(kartu)
  const nama = kartu.node.nama
  if (lebarJudul(nama) !== null) {
    return hitungBaris(nama, Math.max(40, ruang), (t) => lebarJudul(t) ?? 0)
  }
  // Tanpa pengukur (test): perkiraan per huruf, dilebihkan 10 % untuk pemotongan di batas kata.
  const perBaris = Math.max(4, Math.floor(ruang / LEBAR_HURUF))
  return Math.max(1, Math.ceil((nama.length * 1.1) / perBaris))
}

/** Tinggi paling kecil yang masih memuat seluruh isi kartu pada lebar `w`. */
export function tinggiIsi(kartu: Kartu, w: number): number {
  if (kartu.lainnya !== null) return 44
  if (kartu.node.jenis === 'grup' && kartu.dilipat) return TINGGI_DILIPAT
  return (
    TINGGI_BINGKAI +
    barisNama(kartu, w) * TINGGI_BARIS_NAMA +
    TINGGI_BARIS_BAWAH +
    (kartu.node.jenis === 'chat' && kartu.ringkasan ? TINGGI_RINGKASAN : 0)
  )
}

/**
 * Ukuran kartu: lebar dari pengaturan user (bawaan 300), tinggi paling sedikit setinggi isinya
 * atau setinggi yang diatur user (T-092).
 */
export function ukuranKartu(kartu: Kartu): Ukuran {
  if (kartu.lainnya !== null) return { w: 270, h: 44 }
  const w = kartu.node.lebar ?? LEBAR_KARTU_BAWAAN
  return { w, h: Math.max(kartu.node.tinggi ?? 0, tinggiIsi(kartu, w)) }
}

/**
 * Susun hutan kartu (node paling atas `parent_id` NULL) ke dalam kotak.
 * Daun menggeser kursor `y`; induk ditaruh di tengah vertikal anak pertama–terakhir.
 */
export function susunTataLetak(hutan: Kartu[]): TataLetak {
  const kotak = new Map<number, Kotak>()
  const sambungan: Array<[number, number]> = []
  let y = 0

  const tempatkan = (kartu: Kartu, x: number, palingAtas: boolean): void => {
    const ukuran = ukuranKartu(kartu)
    const anak = kartu.anak
    if (anak.length === 0) {
      kotak.set(kartu.node.id, { x, y, ...ukuran })
      y += ukuran.h + JARAK_Y
    } else {
      for (const k of anak) {
        sambungan.push([kartu.node.id, k.node.id])
        tempatkan(k, x + ukuran.w + JARAK_X, false)
      }
      const atas = kotak.get(anak[0].node.id)!
      const bawah = kotak.get(anak[anak.length - 1].node.id)!
      kotak.set(kartu.node.id, {
        x,
        y: (atas.y + atas.h / 2 + bawah.y + bawah.h / 2) / 2 - ukuran.h / 2,
        ...ukuran
      })
    }
    if (palingAtas) y += JARAK_CABANG
  }

  for (const k of hutan) tempatkan(k, 0, true)

  let lebar = 0
  let tinggi = 0
  for (const k of kotak.values()) {
    lebar = Math.max(lebar, k.x + k.w)
    tinggi = Math.max(tinggi, k.y + k.h)
  }
  return { kotak, sambungan, lebar, tinggi }
}

/** Kurva sambungan dari tepi kanan induk ke tepi kiri anak (mengikuti mockup). */
export function jalurKurva(a: Kotak, b: Kotak): string {
  const x1 = a.x + a.w
  const y1 = a.y + a.h / 2
  const x2 = b.x - 6
  const y2 = b.y + b.h / 2
  const m = (x2 - x1) / 2
  return `M${x1},${y1} C${x1 + m},${y1} ${x2 - m},${y2} ${x2},${y2}`
}
