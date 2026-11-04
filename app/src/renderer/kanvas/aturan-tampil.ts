/** Aturan apa yang digambar di kanvas (K-16). Fungsi murni, tanpa DOM. */
import type { StatusChat } from '@shared/tipe'
import type { Kartu } from './pohon'

/** Batas chat yang digambar per grup. Nilai awal, nanti bisa jadi pengaturan. */
export const BATAS_CHAT = 8

/** Urutan penting: yang butuh perhatian tampil dulu, `beres` paling akhir. */
const URUTAN_STATUS: StatusChat[] = ['butuh_kamu', 'kendala', 'jalan', 'nunggu', 'beres']

const peringkat = (k: Kartu): number => URUTAN_STATUS.indexOf(k.status ?? 'nunggu')

/** Chat yang lebih baru bergerak lebih dulu; tanpa waktu dianggap paling lama. */
function banding(a: Kartu, b: Kartu): number {
  return (
    peringkat(a) - peringkat(b) ||
    (b.aktifTerakhir ?? '').localeCompare(a.aktifTerakhir ?? '') ||
    a.node.urutan - b.node.urutan ||
    a.node.id - b.node.id
  )
}

export interface OpsiTampil {
  batas?: number
  /** Untuk tombol "Tampilkan yang beres" (T-026). Default mati. */
  tampilkanBeres?: boolean
  /** Node yang sedang diisi namanya: selalu digambar, walau melewati batas chat (T-023). */
  paksa?: number | null
}

/** Kartu pengganti chat yang tidak muat. Id negatif supaya tidak bentrok dengan node asli. */
function kartuLainnya(grup: Kartu, jumlah: number): Kartu {
  return {
    ...grup,
    node: { ...grup.node, id: -grup.node.id, parent_id: grup.node.id, nama: '' },
    anak: [],
    status: null,
    ringkasan: null,
    hitung: {},
    beres: 0,
    lainnya: jumlah,
    dilipat: false,
    pratinjau: [],
    jumlahChat: 0
  }
}

/** Jumlah chat (semua status) di bawah daftar kartu, sedalam apa pun, tanpa yang diarsip. */
function jumlahDaun(daftar: Kartu[]): number {
  let n = 0
  for (const k of daftar) {
    if (k.node.diarsip) continue
    n += k.node.jenis === 'chat' ? 1 : jumlahDaun(k.anak)
  }
  return n
}

/**
 * Pangkas hutan kartu sesuai K-16:
 * - node yang diarsip tidak digambar;
 * - chat `beres` tidak digambar, dihitung di `beres` milik grupnya (kecuali `tampilkanBeres`);
 * - paling banyak `batas` chat per grup, sisanya jadi satu kartu `lainnya`.
 * Grup (anak yang berupa grup) selalu digambar dan ditaruh sebelum chat.
 */
export function terapkanAturanTampil(hutan: Kartu[], opsi: OpsiTampil = {}): Kartu[] {
  const batas = opsi.batas ?? BATAS_CHAT
  const sembunyikanBeres = !opsi.tampilkanBeres

  const olah = (kartu: Kartu): Kartu => {
    if (kartu.node.jenis !== 'grup') return kartu
    const hidup = kartu.anak.filter((k) => !k.node.diarsip)
    const grup = hidup.filter((k) => k.node.jenis === 'grup').map(olah)
    const semuaChat = hidup.filter((k) => k.node.jenis === 'chat')
    const beres = semuaChat.filter((k) => k.status === 'beres')
    const tampil = semuaChat
      .filter((k) => !(sembunyikanBeres && k.status === 'beres'))
      .sort(banding)

    // Node yang sedang diedit naik ke depan supaya isiannya tidak tersembunyi di "+N lainnya".
    const dipaksa = tampil.findIndex((k) => k.node.id === opsi.paksa)
    if (dipaksa >= batas) tampil.unshift(...tampil.splice(dipaksa, 1))
    const dipakai = tampil.slice(0, batas)
    const anak = [...grup, ...dipakai]
    if (tampil.length > batas) anak.push(kartuLainnya(kartu, tampil.length - batas))
    // Grup yang dilipat jadi pratinjau mini. Akar (tanpa induk) tidak bisa dilipat, dan grup
    // tanpa isi tidak punya apa-apa untuk dilipat.
    if (kartu.node.dilipat && kartu.node.parent_id !== null && anak.length > 0) {
      return {
        ...kartu,
        anak: [],
        dilipat: true,
        pratinjau: anak,
        jumlahChat: jumlahDaun(hidup),
        beres: 0
      }
    }
    return { ...kartu, anak, beres: sembunyikanBeres ? beres.length : 0 }
  }

  return hutan.filter((k) => !k.node.diarsip).map(olah)
}
