/**
 * Akses tabel `mcp_server` (T-140). Kolom `argumen`, `env`, dan `uji` disimpan sebagai JSON;
 * semua penguraian terjadi di sini supaya bagian lain hanya melihat tipe domainnya.
 */

import type { EnvMcp, HasilUjiMcp, McpServer } from '@shared/tipe'
import { barisBanyak, barisSatu, jalankan } from './koneksi'

const KOLOM =
  'id, nama, jenis, perintah, argumen, url, env, folder_kerja, aktif, uji, dibuat, diubah'

/** Batas tool yang disimpan dari hasil tes; sisanya tidak berguna untuk layar. */
const BATAS_ALAT_DISIMPAN = 60

interface BarisMcp {
  id: number
  nama: string
  jenis: 'stdio' | 'http'
  perintah: string | null
  argumen: string
  url: string | null
  env: string
  folder_kerja: string | null
  aktif: number
  uji: string | null
  dibuat: string
  diubah: string | null
}

function urai<T>(teks: string | null, cadangan: T): T {
  if (teks === null || teks === '') return cadangan
  try {
    return JSON.parse(teks) as T
  } catch {
    return cadangan
  }
}

/** Baris database → bentuk yang dipakai kode lain. */
export function keDomain(b: BarisMcp): McpServer {
  const argumen = urai<unknown>(b.argumen, [])
  const env = urai<unknown>(b.env, [])
  return {
    id: b.id,
    nama: b.nama,
    jenis: b.jenis,
    perintah: b.perintah,
    argumen: Array.isArray(argumen)
      ? argumen.filter((a): a is string => typeof a === 'string')
      : [],
    url: b.url,
    env: Array.isArray(env)
      ? env
          .filter((e): e is EnvMcp => typeof e === 'object' && e !== null && 'kunci' in e)
          .map((e) => ({
            kunci: String(e.kunci ?? ''),
            nilai: typeof e.nilai === 'string' ? e.nilai : null,
            ref: typeof e.ref === 'string' ? e.ref : null
          }))
      : [],
    folder_kerja: b.folder_kerja,
    aktif: b.aktif === 1,
    uji: normalUji(urai<unknown>(b.uji, null)),
    dibuat: b.dibuat,
    diubah: b.diubah
  }
}

function normalUji(nilai: unknown): HasilUjiMcp | null {
  if (typeof nilai !== 'object' || nilai === null) return null
  const o = nilai as Partial<HasilUjiMcp>
  if (typeof o.ok !== 'boolean') return null
  return {
    ok: o.ok,
    lama_ms: typeof o.lama_ms === 'number' ? o.lama_ms : 0,
    protokol: typeof o.protokol === 'string' ? o.protokol : null,
    alat: Array.isArray(o.alat) ? o.alat.filter((a): a is string => typeof a === 'string') : [],
    pesan: typeof o.pesan === 'string' ? o.pesan : null
  }
}

export function daftarMcp(): McpServer[] {
  return barisBanyak<BarisMcp>(`SELECT ${KOLOM} FROM mcp_server ORDER BY nama COLLATE NOCASE`).map(
    keDomain
  )
}

export function ambilMcp(id: number): McpServer | undefined {
  const b = barisSatu<BarisMcp>(`SELECT ${KOLOM} FROM mcp_server WHERE id = ?`, id)
  return b ? keDomain(b) : undefined
}

export function cariMcpNama(nama: string): McpServer | undefined {
  const b = barisSatu<BarisMcp>(
    `SELECT ${KOLOM} FROM mcp_server WHERE lower(nama) = lower(?)`,
    nama.trim()
  )
  return b ? keDomain(b) : undefined
}

export interface IsiMcp {
  nama: string
  jenis: 'stdio' | 'http'
  perintah?: string | null
  argumen?: string[]
  url?: string | null
  env?: EnvMcp[]
  folder_kerja?: string | null
  aktif?: boolean
}

export function buatMcp(isi: IsiMcp): McpServer {
  const { id } = jalankan(
    `INSERT INTO mcp_server (nama, jenis, perintah, argumen, url, env, folder_kerja, aktif)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    isi.nama,
    isi.jenis,
    isi.perintah ?? null,
    JSON.stringify(isi.argumen ?? []),
    isi.url ?? null,
    JSON.stringify(isi.env ?? []),
    isi.folder_kerja ?? null,
    isi.aktif === false ? 0 : 1
  )
  return ambilMcp(id)!
}

/** Kolom yang boleh diubah; `env` sudah berisi `ref` untuk nilai rahasia (lihat ipc/mcp.ts). */
export type KolomMcp = Partial<Omit<IsiMcp, 'nama'>> & { nama?: string }

export function ubahMcp(id: number, kolom: KolomMcp): McpServer {
  const bagian: string[] = []
  const nilai: (string | number | null)[] = []
  const dorong = (sql: string, v: string | number | null): void => {
    bagian.push(sql)
    nilai.push(v)
  }
  if (kolom.nama !== undefined) dorong('nama = ?', kolom.nama)
  if (kolom.jenis !== undefined) dorong('jenis = ?', kolom.jenis)
  if (kolom.perintah !== undefined) dorong('perintah = ?', kolom.perintah ?? null)
  if (kolom.argumen !== undefined) dorong('argumen = ?', JSON.stringify(kolom.argumen))
  if (kolom.url !== undefined) dorong('url = ?', kolom.url ?? null)
  if (kolom.env !== undefined) dorong('env = ?', JSON.stringify(kolom.env))
  if (kolom.folder_kerja !== undefined) dorong('folder_kerja = ?', kolom.folder_kerja ?? null)
  if (kolom.aktif !== undefined) dorong('aktif = ?', kolom.aktif ? 1 : 0)
  if (bagian.length === 0) return ambilMcp(id)!
  jalankan(
    `UPDATE mcp_server SET ${bagian.join(', ')}, diubah = datetime('now') WHERE id = ?`,
    ...nilai,
    id
  )
  return ambilMcp(id)!
}

export function hapusMcp(id: number): void {
  jalankan('DELETE FROM mcp_server WHERE id = ?', id)
}

/** Simpan hasil "Tes koneksi" supaya status di layar tidak hilang saat aplikasi ditutup. */
export function simpanUjiMcp(id: number, uji: HasilUjiMcp): void {
  const ringkas: HasilUjiMcp = { ...uji, alat: uji.alat.slice(0, BATAS_ALAT_DISIMPAN) }
  jalankan('UPDATE mcp_server SET uji = ? WHERE id = ?', JSON.stringify(ringkas), id)
}
