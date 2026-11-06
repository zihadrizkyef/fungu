/** Tata letak pohon kiri → kanan, diporting dari design/acuan/Fungu Node Tree.html. */
import type { Kartu } from './pohon'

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

/** Tinggi tambahan untuk baris chip info (folder kerja, T-069) di bawah judul. */
const TINGGI_BARIS_INFO = 24
/** Lebar minimum kartu yang punya baris chip info. */
const LEBAR_MIN_INFO = 300

/**
 * Setiap kartu grup/chat punya baris bawah: chip folder/pemakaian di kiri, ikon aksi di kanan
 * (T-090, opsi B). Kartu "+N chat lainnya" tidak.
 */
export const adaBarisInfo = (kartu: Kartu): boolean => kartu.lainnya === null

/** Ukuran kartu mengikuti mockup: chat lebih tinggi, grup lebar mengikuti nama. */
export function ukuranKartu(kartu: Kartu): Ukuran {
  const { w, h } = ukuranDasar(kartu)
  if (kartu.lainnya !== null || !adaBarisInfo(kartu)) return { w, h }
  // Baris chip butuh lebar kartu chat supaya biaya, token, dan folder tidak saling menjepit.
  return { w: Math.max(w, LEBAR_MIN_INFO), h: h + TINGGI_BARIS_INFO }
}

function ukuranDasar(kartu: Kartu): Ukuran {
  if (kartu.lainnya !== null) return { w: 270, h: 44 }
  // Tanpa baris ringkasan pesan terakhir, kartu chat lebih pendek (baris bawah ditambah di `ukuranKartu`).
  if (kartu.node.jenis === 'chat') return { w: 270, h: kartu.ringkasan ? 74 : 50 }
  // Chip `✓ N` butuh ruang ekstra di kartu grup.
  const ruangChip = kartu.beres ? 50 : 0
  const lebar = Math.max(200, 170 + kartu.node.nama.length * 8.5 + ruangChip)
  // Grup yang dilipat memuat pratinjau mini, jadi lebih tinggi (mockup).
  if (kartu.dilipat) return { w: Math.max(250, lebar), h: 136 }
  return { w: lebar, h: 48 }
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
