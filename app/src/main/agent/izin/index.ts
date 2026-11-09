import { randomUUID } from 'node:crypto'
import { tambahEvent } from '../../db/event-repo'
import { umumkanEvent } from '../arus-event'
import { terapkanStatus } from '../perubahan-status'

/** Satu permintaan izin yang belum dijawab user. */
export interface PermintaanIzin {
  id: string
  nodeId: number
  /** Nama alat/a system yang meminta, mis. `tulis_file` atau `jalankan_perintah`. */
  alat: string
  /** Satu baris yang dibaca user, mis. "Menulis src/index.ts". */
  ringkas: string
  /** Isi lengkap (mis. perintah shell atau potongan isi berkas), boleh null. */
  detail: string | null
  /** Pilihan "jangan tanya lagi" (dari saran CLI), `null` bila tidak ada (T-102). */
  pilihan: PilihanIzin | null
  /** Pertanyaan berpilihan (alat `AskUserQuestion`); bila ada, kartu menampilkan pilihan, bukan Boleh/Jangan. */
  pertanyaan: PertanyaanAgent[] | null
}

/** Satu pertanyaan dari agent beserta pilihan jawabannya. */
export interface PertanyaanAgent {
  pertanyaan: string
  judul: string
  banyak: boolean
  pilihan: { label: string; keterangan: string }[]
}

/** Pilihan tambahan di kartu izin: tombol "Boleh, dan <label>" dengan keterangan kecil. */
export interface PilihanIzin {
  label: string
  keterangan: string
}

/** Jawaban user: `terus` = pilih "jangan tanya lagi" (hanya berarti bila `boleh`). */
export interface JawabanIzin {
  boleh: boolean
  terus: boolean
  /** Jawaban kartu pertanyaan: teks pertanyaan → label pilihan (beberapa dipisah koma). */
  jawaban?: Record<string, string>
}

interface Tunggu {
  permintaan: PermintaanIzin
  selesai: (jawaban: JawabanIzin) => void
}

/** Permintaan yang belum dijawab, per id. */
const menunggu = new Map<string, Tunggu>()

/**
 * Chat dengan "Selalu izinkan (chat ini)" aktif (T-137, C10): semua permintaan izin chat
 * ini dijawab "boleh" selama sesi proses hidup. Pertanyaan agent dan perintah berbahaya
 * tetap lewat ke user (cek ada di `otomatis.ts`). Hilang saat agent berhenti atau keluar.
 */
const selaluIzin = new Set<number>()

export function aturSelaluIzin(nodeId: number, aktif: boolean): void {
  if (aktif) selaluIzin.add(nodeId)
  else selaluIzin.delete(nodeId)
}

export function selaluIzinAktif(nodeId: number): boolean {
  return selaluIzin.has(nodeId)
}

/** Pemeriksa jawaban otomatis (aturan proyek + selalu izinkan); dipasang dari `otomatis.ts`. */
type PemeriksaOtomatis = (permintaan: PermintaanIzin) => string | null
let pemeriksaOtomatis: PemeriksaOtomatis | null = null

export function pasangPemeriksaOtomatis(p: PemeriksaOtomatis | null): void {
  pemeriksaOtomatis = p
}

/** Maksimum karakter detail yang disimpan. */
const BATAS_DETAIL = 4000

function simpan(nodeId: number, jenis: string, isi: Record<string, unknown>): void {
  const teks = JSON.stringify(isi)
  const tersimpan = tambahEvent({
    node_id: nodeId,
    jenis,
    isi: teks,
    parent_tool_id: null
  })
  umumkanEvent({ nodeId, jenis, isi: teks, parentToolId: null, tersimpan })
}

/**
 * Minta izin user sebelum menjalankan sesuatu. `Promise` selesai dengan `true` (boleh) atau
 * `false` (jangan dulu / dibatalkan). Status chat jadi `butuh_kamu` selama menunggu (K-19).
 */
export function mintaIzin(
  nodeId: number,
  minta: { id?: string; alat: string; ringkas: string; detail?: string | null }
): Promise<boolean> {
  return mintaIzinPilihan(nodeId, minta).then((j) => j.boleh)
}

/** Seperti `mintaIzin`, tapi kartunya boleh membawa pilihan "jangan tanya lagi" dan jawabannya lengkap. */
export function mintaIzinPilihan(
  nodeId: number,
  minta: {
    id?: string
    alat: string
    ringkas: string
    detail?: string | null
    pilihan?: PilihanIzin | null
    pertanyaan?: PertanyaanAgent[] | null
  }
): Promise<JawabanIzin> {
  // `id` boleh diisi pemanggil (mis. request_id dari CLI Claude) supaya jawaban dan pembatalan bisa dicocokkan.
  const id = minta.id ?? randomUUID()
  const detail =
    minta.detail == null || minta.detail === '' ? null : minta.detail.slice(0, BATAS_DETAIL)
  const permintaan: PermintaanIzin = {
    id,
    nodeId,
    alat: minta.alat,
    ringkas: minta.ringkas,
    detail,
    pilihan: minta.pilihan ?? null,
    pertanyaan: minta.pertanyaan ?? null
  }

  // Jawab otomatis (T-137, C03/C10): permintaan yang cocok aturan proyek atau "Selalu
  // izinkan (chat ini)" tidak membuat kartu. Catatan kecilnya muncul di aliran lewat
  // event `izin_jawab` berisi `otomatis` (C05), diparse panel chat.
  const asal = pemeriksaOtomatis?.(permintaan) ?? null
  if (asal !== null) {
    simpan(nodeId, 'izin_jawab', {
      id,
      boleh: true,
      otomatis: asal,
      alat: permintaan.alat,
      ringkas: permintaan.ringkas
    })
    terapkanStatus(nodeId, { tipe: 'izin_dijawab' })
    return Promise.resolve({ boleh: true, terus: false })
  }

  return new Promise<JawabanIzin>((selesai) => {
    menunggu.set(id, { permintaan, selesai })
    simpan(nodeId, 'izin', {
      id,
      alat: permintaan.alat,
      ringkas: permintaan.ringkas,
      detail: permintaan.detail,
      pilihan: permintaan.pilihan,
      pertanyaan: permintaan.pertanyaan
    })
    terapkanStatus(nodeId, { tipe: 'izin_diminta' })
  })
}

/** Permintaan yang masih menunggu jawaban (untuk mengingatkan user setelah panel ditutup). */
export function permintaanMenunggu(nodeId?: number): PermintaanIzin[] {
  return [...menunggu.values()]
    .map((t) => t.permintaan)
    .filter((p) => nodeId === undefined || p.nodeId === nodeId)
}

/**
 * Jawab satu permintaan izin. `false` dikembalikan bila id itu tidak (lagi) menunggu,
 * mis. sudah dijawab atau agent sudah dihentikan.
 */
export function jawabIzin(
  id: string,
  boleh: boolean,
  terus = false,
  jawaban?: Record<string, string>
): boolean {
  const tunggu = menunggu.get(id)
  if (!tunggu) return false
  menunggu.delete(id)
  // "Jangan tanya lagi" hanya sah bila kartunya memang menawarkannya.
  const lanjut = boleh && terus && tunggu.permintaan.pilihan !== null
  // Jawaban hanya berarti untuk kartu pertanyaan yang diizinkan.
  const isiJawaban = boleh && tunggu.permintaan.pertanyaan !== null ? jawaban : undefined
  simpan(tunggu.permintaan.nodeId, 'izin_jawab', {
    id,
    boleh,
    ...(lanjut ? { terus: true } : {}),
    ...(isiJawaban ? { jawaban: isiJawaban } : {})
  })
  terapkanStatus(tunggu.permintaan.nodeId, { tipe: 'izin_dijawab' })
  tunggu.selesai({ boleh, terus: lanjut, jawaban: isiJawaban })
  return true
}

/** Batalkan satu permintaan (mis. CLI membatalkannya sendiri). Dianggap "jangan"; `false` bila tak menunggu. */
export function batalkanIzinPermintaan(id: string): boolean {
  const tunggu = menunggu.get(id)
  if (!tunggu) return false
  menunggu.delete(id)
  simpan(tunggu.permintaan.nodeId, 'izin_jawab', { id, boleh: false, batal: true })
  terapkanStatus(tunggu.permintaan.nodeId, { tipe: 'izin_dijawab' })
  tunggu.selesai({ boleh: false, terus: false })
  return true
}

/** Batalkan semua permintaan milik satu chat (agent dihentikan / proses keluar). Dianggap "jangan". */
export function batalkanIzin(nodeId: number): void {
  // Sesi prosesnya sudah tidak hidup: "Selalu izinkan (chat ini)" ikut hilang (C10).
  selaluIzin.delete(nodeId)
  for (const [id, tunggu] of [...menunggu]) {
    if (tunggu.permintaan.nodeId !== nodeId) continue
    menunggu.delete(id)
    simpan(nodeId, 'izin_jawab', { id, boleh: false, batal: true })
    tunggu.selesai({ boleh: false, terus: false })
  }
}
