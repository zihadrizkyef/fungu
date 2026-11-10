/**
 * Server MCP yang **sudah** dipasang langsung di CLI (`claude mcp add`, `.mcp.json`, atau
 * `~/.claude.json`). Fungu tidak mengubahnya — hanya menampilkan supaya user tahu apa yang
 * sudah aktif dan tidak menambah server kembar (T-140).
 */

import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { McpDariCli } from '@shared/tipe'

/** Satu baris `mcpServers` di berkas CLI; bentuknya sama dengan yang dipakai `--mcp-config`. */
interface IsiServerCli {
  type?: unknown
  command?: unknown
  args?: unknown
  url?: unknown
  env?: unknown
}

export interface OpsiDariCli {
  /** Folder kerja yang ikut diperiksa (`<folder>/.mcp.json`); kosong = hanya berkas global. */
  folderKerja?: string | null
  /** Pengganti pembaca berkas (dipakai test). `null` = berkas tidak ada/rusak. */
  bacaBerkas?: (jalur: string) => string | null
  /** Pengganti `os.homedir()` (dipakai test). */
  home?: string
}

const bacaAsli = (jalur: string): string | null => {
  try {
    if (!existsSync(jalur)) return null
    return readFileSync(jalur, 'utf8')
  } catch {
    return null
  }
}

function objek(nilai: unknown): Record<string, unknown> | null {
  return typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai)
    ? (nilai as Record<string, unknown>)
    : null
}

/** Ringkasan satu server: perintah + argumen, atau URL-nya. */
export function ringkasServerCli(isi: unknown): { jenis: McpDariCli['jenis']; ringkas: string } {
  const s = objek(isi) as IsiServerCli | null
  if (s === null) return { jenis: 'lain', ringkas: '' }
  const url = typeof s.url === 'string' ? s.url : null
  if (url !== null && url !== '') {
    return { jenis: 'http', ringkas: url }
  }
  const perintah = typeof s.command === 'string' ? s.command : null
  if (perintah !== null && perintah !== '') {
    const args = Array.isArray(s.args)
      ? s.args.filter((a): a is string => typeof a === 'string')
      : []
    return { jenis: 'stdio', ringkas: [perintah, ...args].join(' ') }
  }
  return { jenis: 'lain', ringkas: '' }
}

/** Ambil semua server dari satu berkas JSON; `null` bila berkas tidak ada atau rusak. */
function uraiBerkas(teks: string | null): Record<string, unknown> | null {
  if (teks === null) return null
  try {
    return objek(JSON.parse(teks))
  } catch {
    // Berkas rusak: jangan gagalkan layar pengaturan karenanya.
    return null
  }
}

/** Baris dari satu objek `mcpServers`. */
function barisServer(
  servers: unknown,
  sumber: string,
  hasil: McpDariCli[],
  terlihat: Set<string>
): void {
  const isi = objek(servers)
  if (isi === null) return
  for (const [nama, entri] of Object.entries(isi)) {
    const kunci = nama.toLowerCase()
    if (terlihat.has(kunci)) continue
    terlihat.add(kunci)
    const { jenis, ringkas } = ringkasServerCli(entri)
    hasil.push({ nama, sumber, jenis, ringkas })
  }
}

/**
 * Kumpulkan server dari `~/.claude.json` (global + bagian proyek) dan `<folder>/.mcp.json`.
 * Nama yang sudah muncul tidak dimasukkan dua kali; sumber pertama yang dicatat.
 */
export function serverDariCli(opsi: OpsiDariCli = {}): McpDariCli[] {
  const baca = opsi.bacaBerkas ?? bacaAsli
  const home = opsi.home ?? homedir()
  const hasil: McpDariCli[] = []
  const terlihat = new Set<string>()

  const global = uraiBerkas(baca(join(home, '.claude.json')))
  if (global !== null) {
    barisServer(global.mcpServers, '~/.claude.json', hasil, terlihat)
    // Bagian per proyek di berkas yang sama: `projects["<path>"].mcpServers`.
    const projects = objek(global.projects)
    if (projects !== null) {
      for (const isi of Object.values(projects)) {
        barisServer(objek(isi)?.mcpServers, '~/.claude.json (proyek)', hasil, terlihat)
      }
    }
  }

  const folder = (opsi.folderKerja ?? '').trim()
  if (folder !== '') {
    const lokal = uraiBerkas(baca(join(folder, '.mcp.json')))
    if (lokal !== null) barisServer(lokal.mcpServers, '.mcp.json proyek', hasil, terlihat)
  }

  return hasil.sort((a, b) => a.nama.localeCompare(b.nama))
}
