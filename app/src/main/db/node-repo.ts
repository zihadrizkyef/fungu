import { CHAT_PER_HALAMAN, HARI_ARSIP_OTOMATIS } from '@shared/konstanta'
import type {
  BarisDaftarChat,
  ChatRujukan,
  HalamanDaftarChat,
  Node,
  NodeBaru,
  NodeUbah,
  PermintaanDaftarChat,
  StatusChat,
  SumberTerakhir,
  TabDaftarChat
} from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan, transaksi } from './koneksi'

const KOLOM = `
  id, parent_id, jenis, nama, ikon, warna, folder_kerja,
  bintang, dilipat, urutan, geser_x, geser_y, lebar, tinggi, dibuat, diarsip
`

export function ambilNode(id: number): Node | undefined {
  return barisSatu<Node>(`SELECT ${KOLOM} FROM node WHERE id = ?`, id)
}

export function daftarAnak(
  parentId: number | null,
  opsi: { termasukArsip?: boolean } = {}
): Node[] {
  const saringArsip = opsi.termasukArsip ? '' : 'AND diarsip IS NULL'
  return barisBanyak<Node>(
    `SELECT ${KOLOM} FROM node WHERE parent_id IS ? ${saringArsip} ORDER BY urutan, id`,
    parentId
  )
}

/** Semua node sekaligus; kanvas membangun pohonnya sendiri. */
export function ambilPohon(opsi: { termasukArsip?: boolean } = {}): Node[] {
  const saringArsip = opsi.termasukArsip ? '' : 'WHERE diarsip IS NULL'
  return barisBanyak<Node>(
    `SELECT ${KOLOM} FROM node ${saringArsip} ORDER BY parent_id, urutan, id`
  )
}

function urutanBerikut(parentId: number | null): number {
  const baris = barisSatu<{ berikut: number }>(
    'SELECT COALESCE(MAX(urutan), -1) + 1 AS berikut FROM node WHERE parent_id IS ?',
    parentId
  )
  return baris?.berikut ?? 0
}

export function buatNode(data: NodeBaru): Node {
  const parentId = data.parent_id ?? null
  return transaksi(() => {
    const { id } = jalankan(
      `INSERT INTO node (parent_id, jenis, nama, ikon, warna, folder_kerja, bintang, dilipat, urutan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      parentId,
      data.jenis,
      data.nama,
      data.ikon ?? null,
      data.warna ?? null,
      data.folder_kerja ?? null,
      data.bintang ?? 0,
      data.dilipat ?? 0,
      data.urutan ?? urutanBerikut(parentId)
    )
    return ambilNode(id)!
  })
}

/** Ubah kolom tampilan. `parent_id` dan `jenis` tidak lewat sini — pakai pindahNode. */
export function ubahNode(id: number, ubah: NodeUbah): Node {
  const kolom = Object.keys(ubah) as (keyof NodeUbah)[]
  if (kolom.length === 0) return ambilNode(id)!

  const set = kolom.map((k) => `${k} = ?`).join(', ')
  const nilai = kolom.map((k) => ubah[k] ?? null)
  jalankan(`UPDATE node SET ${set} WHERE id = ?`, ...nilai, id)
  return ambilNode(id)!
}

/**
 * Sumber AI terakhir yang dipakai di bawah grup induk node ini. Kalau induk langsung belum
 * punya catatan, ikut leluhur terdekat yang punya. null = belum pernah ada yang memilih.
 */
export function ambilSumberTerakhir(nodeId: number): SumberTerakhir | null {
  let id = ambilNode(nodeId)?.parent_id ?? null
  while (id !== null) {
    const baris = barisSatu<{
      parent_id: number | null
      sumber_provider_id: number | null
      sumber_model: string | null
      sumber_effort: string | null
    }>(
      'SELECT parent_id, sumber_provider_id, sumber_model, sumber_effort FROM node WHERE id = ?',
      id
    )
    if (!baris) return null
    if (baris.sumber_provider_id !== null) {
      return {
        provider_id: baris.sumber_provider_id,
        model: baris.sumber_model,
        effort: baris.sumber_effort
      }
    }
    id = baris.parent_id
  }
  return null
}

/** Catat pilihan terakhir di grup induk langsung; chat tanpa induk (akar) tidak mencatat apa-apa. */
export function simpanSumberTerakhir(nodeId: number, sumber: SumberTerakhir): void {
  const induk = ambilNode(nodeId)?.parent_id ?? null
  if (induk === null) return
  jalankan(
    'UPDATE node SET sumber_provider_id = ?, sumber_model = ?, sumber_effort = ? WHERE id = ?',
    sumber.provider_id,
    sumber.model,
    sumber.effort,
    induk
  )
}

/**
 * Mode izin yang diwarisi chat ini dari grup di atasnya (T-104). Dicari dari induk langsung ke
 * atas sampai ada yang menyimpan; `null` = belum pernah ada yang memilih.
 */
export function ambilModeIzinTerakhir(nodeId: number): string | null {
  let id = ambilNode(nodeId)?.parent_id ?? null
  while (id !== null) {
    const baris = barisSatu<{ parent_id: number | null; mode_izin: string | null }>(
      'SELECT parent_id, mode_izin FROM node WHERE id = ?',
      id
    )
    if (!baris) return null
    if (baris.mode_izin !== null) return baris.mode_izin
    id = baris.parent_id
  }
  return null
}

/** Simpan mode izin sebagai bawaan grup induk chat ini; tanpa induk tidak mencatat apa-apa. */
export function simpanModeIzinTerakhir(nodeId: number, mode: string): void {
  const induk = ambilNode(nodeId)?.parent_id ?? null
  if (induk === null) return
  jalankan('UPDATE node SET mode_izin = ? WHERE id = ?', mode, induk)
}

/**
 * Jadikan node grup yang masih kosong sebagai chat (T-073). Sekali jalan: tidak ada jalan
 * balik ke grup. Node yang masih berisi (termasuk isi yang diarsipkan) ditolak, sama seperti
 * trigger `node_grup_berisi_tetap_grup`.
 */
export function jadikanChat(id: number): Node {
  return transaksi(() => {
    const node = ambilNode(id)
    if (!node) throw new Error('Node tidak ditemukan')
    if (node.jenis === 'chat') return node
    const isi = barisSatu<{ jumlah: number }>(
      'SELECT COUNT(*) AS jumlah FROM node WHERE parent_id = ?',
      id
    )
    if ((isi?.jumlah ?? 0) > 0) throw new Error('Node ini masih berisi node lain')
    jalankan(`UPDATE node SET jenis = 'chat' WHERE id = ?`, id)
    return ambilNode(id)!
  })
}

/** Pindah ke grup lain, taruh paling akhir. Trigger SQLite menolak lingkaran. */
export function pindahNode(id: number, parentId: number | null): Node {
  return transaksi(() => {
    jalankan(
      'UPDATE node SET parent_id = ?, urutan = ? WHERE id = ?',
      parentId,
      urutanBerikut(parentId),
      id
    )
    return ambilNode(id)!
  })
}

/** Sembunyikan tanpa menghapus. `diarsip = false` mengembalikannya ke kanvas. */
export function arsipNode(id: number, diarsip = true): Node {
  jalankan(
    'UPDATE node SET diarsip = ? WHERE id = ?',
    diarsip ? new Date().toISOString() : null,
    id
  )
  return ambilNode(id)!
}

/**
 * Arsipkan chat `beres` yang sudah lebih dari `hari` hari (K-16). Waktu beres = `aktif_terakhir`,
 * yang diperbarui tiap ganti status (sesi-repo). Chat tanpa `aktif_terakhir` tidak disentuh.
 * Mengembalikan jumlah chat yang diarsipkan.
 */
export function arsipkanBeresLama(
  sekarang: Date = new Date(),
  hari: number = HARI_ARSIP_OTOMATIS
): number {
  const batas = new Date(sekarang.getTime() - hari * 24 * 60 * 60 * 1000).toISOString()
  return jalankan(
    `UPDATE node SET diarsip = ?
     WHERE diarsip IS NULL AND jenis = 'chat' AND id IN (
       SELECT node_id FROM sesi WHERE status = 'beres' AND aktif_terakhir < ?
     )`,
    sekarang.toISOString(),
    batas
  ).perubahan
}

/**
 * Keluarkan chat dari arsip. Chat yang sudah `beres` jadi `nunggu` dan jamnya diperbarui:
 * kalau tetap `beres`, arsip otomatis akan mengarsipkannya lagi pada pemeriksaan berikutnya.
 */
export function pulihkanDariArsip(id: number): Node {
  return transaksi(() => {
    jalankan('UPDATE node SET diarsip = NULL WHERE id = ?', id)
    jalankan(
      `UPDATE sesi SET status = 'nunggu', aktif_terakhir = ? WHERE node_id = ? AND status = 'beres'`,
      new Date().toISOString(),
      id
    )
    return ambilNode(id)!
  })
}

export function hapusNode(id: number): void {
  jalankan('DELETE FROM node WHERE id = ?', id)
}

/** Batas chat yang dikirim ke menu `#`; sisanya disaring user lewat ketikan. */
export const BATAS_CHAT_RUJUKAN = 300

/**
 * Chat lain yang bisa dirujuk dari menu `#` komposer (T-130): nama, jalur grup, dan status.
 * Chat yang diarsip dan chat itu sendiri tidak ikut. Isi percakapan tidak dibaca di sini — menu
 * hanya butuh judul dan id.
 */
export function daftarChatRujukan(kecualiId: number, batas = BATAS_CHAT_RUJUKAN): ChatRujukan[] {
  return barisBanyak<ChatRujukan>(
    `WITH RECURSIVE turun(id, jenis, nama, jalur) AS (
       SELECT id, jenis, nama, '' FROM node WHERE parent_id IS NULL
       UNION ALL
       SELECT n.id, n.jenis, n.nama,
              CASE WHEN turun.jalur = '' THEN turun.nama
                   ELSE turun.jalur || ' › ' || turun.nama END
       FROM node n JOIN turun ON n.parent_id = turun.id
       WHERE turun.jenis = 'grup'
     )
     SELECT n.id AS id, n.nama AS nama, t.jalur AS grup,
            COALESCE(s.status, 'nunggu') AS status
     FROM node n
     JOIN turun t ON t.id = n.id
     LEFT JOIN sesi s ON s.node_id = n.id
     WHERE n.jenis = 'chat' AND n.diarsip IS NULL AND n.id <> ?
     ORDER BY COALESCE(s.aktif_terakhir, '') DESC, n.id DESC
     LIMIT ?`,
    kecualiId,
    batas
  )
}

/** Folder kerja efektif: milik node sendiri atau warisan induk terdekat (view `node_folder`). */
export function folderEfektif(nodeId: number): string | null {
  const baris = barisSatu<{ folder_kerja: string }>(
    'SELECT folder_kerja FROM node_folder WHERE node_id = ?',
    nodeId
  )
  return baris?.folder_kerja ?? null
}

/** Jumlah chat per status di bawah satu grup, sedalam apa pun (view `grup_status`). */
export function statusGrup(grupId: number): Partial<Record<StatusChat, number>> {
  const baris = barisBanyak<{ status: StatusChat; jumlah: number }>(
    'SELECT status, jumlah FROM grup_status WHERE grup_id = ?',
    grupId
  )
  const hasil: Partial<Record<StatusChat, number>> = {}
  for (const b of baris) hasil[b.status] = b.jumlah
  return hasil
}

/** Syarat SQL per tab pada `chat_grup`. Aktif dan Beres hanya chat yang belum diarsip (K-16). */
const SYARAT_TAB: Record<TabDaftarChat, string> = {
  aktif: "diarsip IS NULL AND status <> 'beres'",
  beres: "diarsip IS NULL AND status = 'beres'",
  arsip: 'diarsip IS NOT NULL'
}

/** Tab Aktif berurut seperti kanvas: butuh_kamu, kendala, jalan, nunggu; lalu yang terbaru bergerak. */
const URUTAN_TAB: Record<TabDaftarChat, string> = {
  aktif: `CASE status WHEN 'butuh_kamu' THEN 0 WHEN 'kendala' THEN 1 WHEN 'jalan' THEN 2 ELSE 3 END,
          COALESCE(aktif_terakhir, '') DESC, node_id`,
  beres: "COALESCE(aktif_terakhir, '') DESC, node_id",
  arsip: "diarsip DESC, COALESCE(aktif_terakhir, '') DESC, node_id"
}

/** Semua chat di bawah grup `?` (sedalam apa pun), beserta jalur nama grup perantaranya. */
const CTE_CHAT_GRUP = `
  WITH RECURSIVE turun(id, jenis, nama, jalur) AS (
    SELECT id, jenis, nama, '' FROM node WHERE parent_id = ?
    UNION ALL
    SELECT n.id, n.jenis, n.nama,
           CASE WHEN turun.jalur = '' THEN turun.nama ELSE turun.jalur || ' › ' || turun.nama END
    FROM node n JOIN turun ON n.parent_id = turun.id
    WHERE turun.jenis = 'grup'
  ),
  chat_grup AS (
    SELECT n.id AS node_id, n.nama, n.diarsip, t.jalur,
           COALESCE(s.status, 'nunggu') AS status, s.ringkasan, s.aktif_terakhir
    FROM turun t
    JOIN node n ON n.id = t.id
    LEFT JOIN sesi s ON s.node_id = n.id
    WHERE t.jenis = 'chat'
  )
`

/** Pola LIKE dari teks saringan; `%`, `_`, dan `\` dianggap huruf biasa (ESCAPE '\'). */
function polaSaring(teks: string): string {
  return `%${teks.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`
}

/**
 * Satu halaman chat di bawah grup untuk panel "Semua chat di grup" (K-16).
 * `hitung` untuk seluruh grup tanpa saringan teks; `total` mengikuti saringan.
 */
export function daftarChatGrup(minta: PermintaanDaftarChat): HalamanDaftarChat {
  const halaman = Math.max(1, Math.floor(minta.halaman ?? 1))
  const pola = polaSaring(minta.saring ?? '')
  const syarat = SYARAT_TAB[minta.tab]

  const hitung: Record<TabDaftarChat, number> = { aktif: 0, beres: 0, arsip: 0 }
  for (const b of barisBanyak<{ tab: TabDaftarChat; jumlah: number }>(
    `${CTE_CHAT_GRUP}
     SELECT CASE WHEN diarsip IS NOT NULL THEN 'arsip' WHEN status = 'beres' THEN 'beres' ELSE 'aktif' END AS tab,
            COUNT(*) AS jumlah
     FROM chat_grup GROUP BY tab`,
    minta.grup_id
  )) {
    hitung[b.tab] = b.jumlah
  }

  const total =
    barisSatu<{ jumlah: number }>(
      `${CTE_CHAT_GRUP}
       SELECT COUNT(*) AS jumlah FROM chat_grup WHERE ${syarat} AND nama LIKE ? ESCAPE '\\'`,
      minta.grup_id,
      pola
    )?.jumlah ?? 0

  const baris = barisBanyak<BarisDaftarChat>(
    `${CTE_CHAT_GRUP}
     SELECT node_id, nama, status, ringkasan, aktif_terakhir, diarsip, jalur
     FROM chat_grup WHERE ${syarat} AND nama LIKE ? ESCAPE '\\'
     ORDER BY ${URUTAN_TAB[minta.tab]}
     LIMIT ? OFFSET ?`,
    minta.grup_id,
    pola,
    CHAT_PER_HALAMAN,
    (halaman - 1) * CHAT_PER_HALAMAN
  )

  return { baris, halaman, total, hitung }
}
