/**
 * Simpanan kunci API: terenkripsi dengan DPAPI lewat Electron `safeStorage`,
 * ditulis ke satu berkas di folder data Fungu (bukan database, bukan teks biasa).
 *
 * Database hanya menyimpan `provider.ref_kunci` = nama entri di berkas ini.
 * Kunci asli tidak pernah dikirim ke renderer dan tidak pernah dicatat ke log.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'

/** Enkripsi bisa diganti: di aplikasi `safeStorage`, di test tiruan sederhana. */
export interface Enkriptor {
  /** Enkripsi tersedia di perangkat ini? */
  tersedia(): boolean
  enkripsi(teks: string): Buffer
  dekripsi(data: Buffer): string
}

export interface SimpananKunci {
  /** Berkas tujuan, biasanya `<userData>/rahasia.bin`. */
  jalur: string
  enkriptor: Enkriptor
}

/** Bentuk berkas di disk. Nilai kunci disimpan sebagai base64 hasil enkripsi. */
interface IsiBerkas {
  versi: 1
  kunci: Record<string, string>
}

const VERSI = 1
const BATAS_REF = 200
const BATAS_NILAI = 8000

/** Nama entri kunci. Dipakai `provider.ref_kunci`, jadi dibuat ketat. */
export function refValid(ref: unknown): string {
  if (typeof ref !== 'string') throw new Error('ref_kunci harus teks')
  const bersih = ref.trim()
  if (bersih.length === 0) throw new Error('ref_kunci tidak boleh kosong')
  if (bersih.length > BATAS_REF) throw new Error(`ref_kunci terlalu panjang (maks ${BATAS_REF})`)
  return bersih
}

/** Baca berkas; berkas rusak atau belum ada dianggap kosong. */
export function bacaBerkas(jalur: string): IsiBerkas {
  if (!existsSync(jalur)) return { versi: VERSI, kunci: {} }
  try {
    const data: unknown = JSON.parse(readFileSync(jalur, 'utf8'))
    if (typeof data !== 'object' || data === null) return { versi: VERSI, kunci: {} }
    const mentah = (data as { kunci?: unknown }).kunci
    const kunci: Record<string, string> = {}
    if (typeof mentah === 'object' && mentah !== null) {
      for (const [ref, nilai] of Object.entries(mentah)) {
        if (typeof nilai === 'string' && nilai !== '') kunci[ref] = nilai
      }
    }
    return { versi: VERSI, kunci }
  } catch {
    // Berkas rusak: jangan sampai aplikasi gagal jalan hanya karena kunci.
    return { versi: VERSI, kunci: {} }
  }
}

/** Tulis berkas lewat berkas sementara supaya tidak setengah jadi kalau proses mati. */
function tulisBerkas(jalur: string, isi: IsiBerkas): void {
  const sementara = `${jalur}.tmp`
  writeFileSync(sementara, JSON.stringify(isi), { encoding: 'utf8', mode: 0o600 })
  renameSync(sementara, jalur)
}

/** Kunci API dari user: dibuang spasinya di ujung, tidak boleh kosong. */
export function nilaiValid(nilai: unknown): string {
  if (typeof nilai !== 'string') throw new Error('kunci harus teks')
  const bersih = nilai.trim()
  if (bersih.length === 0) throw new Error('kunci tidak boleh kosong')
  if (bersih.length > BATAS_NILAI) throw new Error(`kunci terlalu panjang (maks ${BATAS_NILAI})`)
  return bersih
}

/** Nama entri kunci milik satu provider; inilah yang disimpan di `provider.ref_kunci`. */
export function refProvider(providerId: number): string {
  return `fungu/provider/${providerId}`
}

/**
 * Nama entri rahasia satu variabel lingkungan server MCP (T-140). Hanya `ref`-nya yang
 * masuk database (`mcp_server.env`), nilainya tetap di Credential Manager (K-24).
 */
export function refMcp(serverId: number, kunciEnv: string): string {
  const bersih = kunciEnv
    .trim()
    .replace(/[^A-Za-z0-9_.-]/g, '_')
    .slice(0, 80)
  return `fungu/mcp/${serverId}/${bersih === '' ? 'nilai' : bersih}`
}

/** Simpan (atau ganti) satu kunci. Melempar galat jelas kalau enkripsi tidak tersedia. */
export function simpanKunci(s: SimpananKunci, ref: unknown, nilai: unknown): void {
  const nama = refValid(ref)
  const teks = nilaiValid(nilai)
  if (!s.enkriptor.tersedia()) {
    throw new Error('Perangkat ini tidak bisa menyimpan kunci (enkripsi OS tidak tersedia).')
  }
  const isi = bacaBerkas(s.jalur)
  isi.kunci[nama] = s.enkriptor.enkripsi(teks).toString('base64')
  tulisBerkas(s.jalur, isi)
}

/** Baca satu kunci; `null` kalau tidak ada atau tidak bisa didekripsi. */
export function bacaKunci(s: SimpananKunci, ref: unknown): string | null {
  const nama = refValid(ref)
  const tersimpan = bacaBerkas(s.jalur).kunci[nama]
  if (!tersimpan) return null
  try {
    return s.enkriptor.dekripsi(Buffer.from(tersimpan, 'base64'))
  } catch {
    return null
  }
}

/** Hapus satu kunci. `true` kalau memang ada yang dihapus. */
export function hapusKunci(s: SimpananKunci, ref: unknown): boolean {
  const nama = refValid(ref)
  const isi = bacaBerkas(s.jalur)
  if (!(nama in isi.kunci)) return false
  delete isi.kunci[nama]
  tulisBerkas(s.jalur, isi)
  return true
}

/** Nama entri yang ada isinya. Untuk pemeriksaan saja, bukan isi kuncinya. */
export function daftarRef(s: SimpananKunci): string[] {
  return Object.keys(bacaBerkas(s.jalur).kunci).sort()
}

/** Apakah kunci ini sudah tersimpan? */
export function adaKunci(s: SimpananKunci, ref: unknown): boolean {
  const nama = refValid(ref)
  return nama in bacaBerkas(s.jalur).kunci
}
