/** Pencarian cepat (Ctrl K, T-052): nama node, ringkasan chat, dan isi percakapan, termasuk arsip. */
import type { HasilCari, JawabanCari, JenisNode, PermintaanCari, StatusChat } from '@shared/tipe'
import { barisBanyak } from './koneksi'

const BATAS_BAWAAN = 8
const BATAS_MAKS = 20
const PANJANG_MAKS = 200
/** Paling banyak baris `event` yang diperiksa per pencarian. */
const BATAS_EVENT = 300
const LEBAR_CUPLIKAN = 70

/** Urutan status: yang butuh perhatian dulu, beres terakhir. */
const RANK: Record<StatusChat, number> = {
  butuh_kamu: 0,
  kendala: 1,
  jalan: 2,
  nunggu: 3,
  beres: 4
}

interface BarisNode {
  id: number
  parent_id: number | null
  jenis: JenisNode
  nama: string
  diarsip: string | null
  status: StatusChat | null
  ringkasan: string | null
  aktif_terakhir: string | null
}

/** Escape `%`, `_`, dan `\` supaya dicari apa adanya di LIKE. */
const lolosLike = (teks: string): string => teks.replace(/[\\%_]/g, '\\$&')

/**
 * Teks yang benar-benar diketik/dibaca di sebuah event: hanya nilai teks di kunci `text` dan
 * `content`. Nama kunci dan penanda seperti `role: "user"` tidak ikut, supaya mencari "user"
 * tidak cocok dengan semua chat.
 */
export function teksDariIsi(isi: string): string[] {
  let data: unknown
  try {
    data = JSON.parse(isi)
  } catch {
    return []
  }
  const hasil: string[] = []
  const telusuri = (nilai: unknown, kunciInduk: string | null): void => {
    if (typeof nilai === 'string') {
      if (kunciInduk === 'text' || kunciInduk === 'content') hasil.push(nilai)
    } else if (Array.isArray(nilai)) {
      for (const x of nilai) telusuri(x, kunciInduk)
    } else if (typeof nilai === 'object' && nilai !== null) {
      for (const [k, v] of Object.entries(nilai)) telusuri(v, k)
    }
  }
  telusuri(data, null)
  return hasil
}

/** Potongan teks di sekitar kecocokan pertama, spasi dirapatkan, diberi `…` bila terpotong. */
export function potongCuplikan(teks: string, cari: string, lebar = LEBAR_CUPLIKAN): string {
  const rapat = teks.replace(/\s+/g, ' ').trim()
  const i = rapat.toLowerCase().indexOf(cari.toLowerCase())
  if (i < 0) return rapat.length > lebar ? `${rapat.slice(0, lebar)}…` : rapat
  const mulai = Math.max(0, i - Math.floor((lebar - cari.length) / 3))
  const akhir = Math.min(rapat.length, mulai + lebar)
  return `${mulai > 0 ? '…' : ''}${rapat.slice(mulai, akhir)}${akhir < rapat.length ? '…' : ''}`
}

/**
 * Cari grup dan chat. Urutan: yang tidak diarsip dulu, kecocokan nama sebelum isi, lalu status
 * (butuh kamu → … → beres), lalu yang terakhir bergerak. Teks kosong menampilkan chat yang belum
 * beres, supaya palet langsung berguna saat dibuka.
 */
export function cariNode(minta: PermintaanCari): JawabanCari {
  const teks = minta.teks.trim().slice(0, PANJANG_MAKS)
  const batas = Math.min(Math.max(1, Math.trunc(minta.batas ?? BATAS_BAWAAN)), BATAS_MAKS)

  const semua = barisBanyak<BarisNode>(
    `SELECT n.id, n.parent_id, n.jenis, n.nama, n.diarsip, s.status, s.ringkasan, s.aktif_terakhir
       FROM node n LEFT JOIN sesi s ON s.node_id = n.id`
  )
  const perId = new Map(semua.map((n) => [n.id, n]))
  // Grup yang diarsip tidak punya tempat di kanvas, jadi tidak ditawarkan; chat di dalamnya tetap ketemu.
  const bisaDitawarkan = (n: BarisNode): boolean => !(n.jenis === 'grup' && n.diarsip)
  const totalChat = semua.filter((n) => n.jenis === 'chat').length

  const jalurDari = (n: BarisNode): string => {
    const nama: string[] = []
    const dilihat = new Set<number>([n.id])
    for (let i = n.parent_id; i !== null && !dilihat.has(i);) {
      dilihat.add(i)
      const induk = perId.get(i)
      if (!induk) break
      nama.unshift(induk.nama)
      i = induk.parent_id
    }
    return nama.join(' › ')
  }

  const kandidat = new Map<
    number,
    { n: BarisNode; cocok: HasilCari['cocok']; cuplikan: string | null }
  >()

  if (teks === '') {
    for (const n of semua) {
      if (n.jenis === 'chat' && !n.diarsip && n.status !== 'beres') {
        kandidat.set(n.id, { n, cocok: 'baru', cuplikan: null })
      }
    }
  } else {
    const kecil = teks.toLowerCase()
    for (const n of semua) {
      if (bisaDitawarkan(n) && n.nama.toLowerCase().includes(kecil)) {
        kandidat.set(n.id, { n, cocok: 'nama', cuplikan: null })
      }
    }
    for (const n of semua) {
      if (kandidat.has(n.id) || !n.ringkasan?.toLowerCase().includes(kecil)) continue
      kandidat.set(n.id, { n, cocok: 'ringkasan', cuplikan: potongCuplikan(n.ringkasan, teks) })
    }
    const events = barisBanyak<{ node_id: number; isi: string }>(
      `SELECT node_id, isi FROM event
        WHERE jenis IN ('teks', 'pesan_user') AND isi LIKE ? ESCAPE '\\'
        ORDER BY id DESC LIMIT ?`,
      `%${lolosLike(teks)}%`,
      BATAS_EVENT
    )
    for (const e of events) {
      const n = perId.get(e.node_id)
      if (!n || kandidat.has(n.id)) continue
      const potongan = teksDariIsi(e.isi).find((t) => t.toLowerCase().includes(kecil))
      if (potongan !== undefined) {
        kandidat.set(n.id, { n, cocok: 'isi', cuplikan: potongCuplikan(potongan, teks) })
      }
    }
  }

  const urut = [...kandidat.values()].sort(
    (a, b) =>
      Number(Boolean(a.n.diarsip)) - Number(Boolean(b.n.diarsip)) ||
      Number(a.cocok !== 'nama') - Number(b.cocok !== 'nama') ||
      (a.n.status ? RANK[a.n.status] : 5) - (b.n.status ? RANK[b.n.status] : 5) ||
      (b.n.aktif_terakhir ?? '').localeCompare(a.n.aktif_terakhir ?? '') ||
      a.n.nama.localeCompare(b.n.nama, 'id')
  )

  return {
    hasil: urut.slice(0, batas).map(({ n, cocok, cuplikan }) => ({
      node_id: n.id,
      jenis: n.jenis,
      nama: n.nama,
      status: n.status,
      diarsip: n.diarsip,
      jalur: jalurDari(n),
      cocok,
      cuplikan
    })),
    cocok: urut.length,
    total_chat: totalChat
  }
}
