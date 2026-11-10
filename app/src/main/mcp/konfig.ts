/**
 * Penyusun `--mcp-config` untuk proses `claude` (T-140). Murni: tidak menyentuh database,
 * berkas, atau Electron, supaya bisa dites langsung.
 *
 * Bentuk yang dihasilkan sama dengan `.mcp.json`:
 * `{ "mcpServers": { "<nama>": { "command": …, "args": […], "env": {…} } } }`
 * untuk stdio, dan `{ "type": "http", "url": … }` untuk server jauh.
 */

import { kunciFolderMcp } from '@shared/mcp'
import type { McpServer } from '@shared/tipe'

// Aturan nama & folder dipakai renderer juga, jadi tinggal di `@shared/mcp`.
export { POLA_NAMA_MCP, pesanNamaMcp } from '@shared/mcp'

/** Panjang maksimum satu berkas config yang masih wajar untuk satu baris perintah. */
const BATAS_CONFIG = 120_000

/** Nama server yang tidak bentrok dengan server lain (dibandingkan tanpa lihat huruf besar/kecil). */
export function namaSudahDipakai(
  nama: string,
  daftar: readonly { nama: string; id: number }[],
  idSendiri: number | null
): boolean {
  const cari = nama.trim().toLowerCase()
  return daftar.some((s) => s.id !== idSendiri && s.nama.toLowerCase() === cari)
}

/** Kunci pembanding folder: slash seragam, huruf kecil di Windows. */
export { kunciFolderMcp } from '@shared/mcp'

/**
 * Server ini ikut disuntik ke chat dengan folder kerja `folderKerja`?
 * Server global (folder_kerja kosong) selalu ikut; server khusus folder hanya bila sama persis.
 */
export function berlakuUntukMcp(
  server: Pick<McpServer, 'aktif' | 'folder_kerja'>,
  folderKerja: string | null
): boolean {
  if (!server.aktif) return false
  if (server.folder_kerja === null || server.folder_kerja.trim() === '') return true
  if (folderKerja === null || folderKerja.trim() === '') return false
  return kunciFolderMcp(server.folder_kerja) === kunciFolderMcp(folderKerja)
}

/** Satu entri `mcpServers` menurut jenis sambungannya. */
export type EntriMcp =
  | { command: string; args: string[]; env?: Record<string, string> }
  | { type: 'http'; url: string; headers?: Record<string, string> }

export interface SiapMcp {
  /** Nilai JSON untuk `--mcp-config`; `null` bila tidak ada satu pun server yang berlaku. */
  json: string | null
  /** Variabel rahasia yang belum ada di simpanan, mis. `github:GITHUB_TOKEN`. */
  hilang: string[]
  /** Server yang tetap dipakai walau sebagian env-nya hilang. */
  dipakai: string[]
}

/**
 * Pasangan kunci–nilai dari daftar env server, dengan rahasia diambil dari simpanan.
 * stdio memakainya sebagai `env` proses, http sebagai `headers` (mis. `Authorization`).
 */
function pasangan(
  server: McpServer,
  bacaRahasia: (ref: string) => string | null
): { isi: Record<string, string>; hilang: string[] } {
  const isi: Record<string, string> = {}
  const hilang: string[] = []
  for (const e of server.env) {
    const kunci = e.kunci.trim()
    if (kunci === '') continue
    if (e.ref) {
      const nilai = bacaRahasia(e.ref)
      if (nilai === null || nilai === '') {
        hilang.push(kunci)
        continue
      }
      isi[kunci] = nilai
      continue
    }
    if (e.nilai !== null && e.nilai !== '') isi[kunci] = e.nilai
  }
  return { isi, hilang }
}

/** Entri config satu server; `null` bila isian wajibnya kosong (mis. stdio tanpa perintah). */
export function entriMcp(
  server: McpServer,
  bacaRahasia: (ref: string) => string | null
): { entri: EntriMcp; hilang: string[] } | null {
  const { isi, hilang } = pasangan(server, bacaRahasia)
  if (server.jenis === 'http') {
    const url = (server.url ?? '').trim()
    if (url === '') return null
    return {
      entri: { type: 'http', url, ...(Object.keys(isi).length > 0 ? { headers: isi } : {}) },
      hilang
    }
  }
  const perintah = (server.perintah ?? '').trim()
  if (perintah === '') return null
  const args = server.argumen.filter((a) => a !== '')
  return {
    entri: { command: perintah, args, ...(Object.keys(isi).length > 0 ? { env: isi } : {}) },
    hilang
  }
}

/**
 * JSON `--mcp-config` untuk satu chat: hanya server yang menyala dan berlaku di folder itu.
 * `null` = jangan kirim flag sama sekali (CLI tetap memakai server milik user sendiri).
 */
export function susunConfigMcp(
  daftar: readonly McpServer[],
  bacaRahasia: (ref: string) => string | null,
  folderKerja: string | null
): SiapMcp {
  const servers: Record<string, EntriMcp> = {}
  const hilang: string[] = []
  const dipakai: string[] = []
  for (const server of daftar) {
    if (!berlakuUntukMcp(server, folderKerja)) continue
    const hasil = entriMcp(server, bacaRahasia)
    if (hasil === null) continue
    servers[server.nama] = hasil.entri
    dipakai.push(server.nama)
    for (const k of hasil.hilang) hilang.push(`${server.nama}:${k}`)
  }
  if (dipakai.length === 0) return { json: null, hilang, dipakai }
  const json = JSON.stringify({ mcpServers: servers })
  // Terlalu panjang untuk satu argumen: lebih baik tidak ada MCP daripada proses gagal jalan.
  if (json.length > BATAS_CONFIG) return { json: null, hilang, dipakai: [] }
  return { json, hilang, dipakai }
}

/** Argumen tambahan untuk CLI. Kosong bila tidak ada server (argv tetap seperti sebelumnya). */
export function argumenConfigMcp(json: string | null): string[] {
  return json === null ? [] : ['--mcp-config', json]
}
