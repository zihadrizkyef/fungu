/**
 * Server MCP yang **sudah** dipasang langsung di CLI (`claude mcp add`, `.mcp.json`, atau
 * `~/.claude.json`). Fungu tidak mengubahnya — hanya menampilkan supaya user tahu apa yang
 * sudah aktif, dan (T-168) bisa **menyalinnya** jadi server milik Fungu lewat tombol Impor.
 *
 * Nilai env yang mirip rahasia tidak pernah ikut ke renderer; pembacaan nilai mentahnya
 * hanya dipakai di main saat impor, lalu langsung dipindah ke Credential Manager (K-24).
 */

import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { kunciRahasiaMcp } from '@shared/mcp'
import type { EnvCliMcp, IsianCliMcp, McpDariCli } from '@shared/tipe'

/** Satu baris `mcpServers` di berkas CLI; bentuknya sama dengan yang dipakai `--mcp-config`. */
interface IsiServerCli {
  type?: unknown
  command?: unknown
  args?: unknown
  url?: unknown
  env?: unknown
  headers?: unknown
}

export interface OpsiDariCli {
  /** Folder kerja yang ikut diperiksa (`<folder>/.mcp.json`); kosong = hanya berkas global. */
  folderKerja?: string | null
  /** Pengganti pembaca berkas (dipakai test). `null` = berkas tidak ada/rusak. */
  bacaBerkas?: (jalur: string) => string | null
  /** Pengganti `os.homedir()` (dipakai test). */
  home?: string
}

/** Satu server CLI sebelum diringkas; `isi` masih objek JSON apa adanya. */
export interface EntriServerCli {
  nama: string
  sumber: string
  isi: unknown
}

/** Nilai env mentah (boleh berisi rahasia) — hanya untuk pemakaian di dalam main. */
export interface EnvMentahCli {
  kunci: string
  nilai: string
  rahasia: boolean
}

/** Isian satu server CLI dengan nilai apa adanya; dipakai tombol Impor. */
export interface IsianMentahServerCli {
  nama: string
  sumber: string
  jenis: IsianCliMcp['jenis']
  perintah: string | null
  argumen: string[]
  url: string | null
  env: EnvMentahCli[]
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

/** Pasangan kunci–nilai dari `env` (stdio) atau `headers` (http), apa adanya. */
function envMentahDari(isi: unknown): EnvMentahCli[] {
  const s = objek(isi) as IsiServerCli | null
  if (s === null) return []
  const sumber = s.headers !== undefined ? s.headers : s.env
  const daftar = objek(sumber)
  if (daftar === null) return []
  const hasil: EnvMentahCli[] = []
  for (const [kunci, nilai] of Object.entries(daftar)) {
    if (typeof nilai !== 'string' && typeof nilai !== 'number' && typeof nilai !== 'boolean') {
      continue
    }
    hasil.push({ kunci, nilai: String(nilai), rahasia: kunciRahasiaMcp(kunci) })
  }
  return hasil
}

/** Isian untuk layar pengaturan: rahasia ditandai, nilainya dibuang. */
export function isianTampilDari(isi: unknown): IsianCliMcp {
  const { jenis } = ringkasServerCli(isi)
  const s = objek(isi) as IsiServerCli | null
  const perintah = jenis === 'stdio' && typeof s?.command === 'string' ? s.command : null
  const url = jenis === 'http' && typeof s?.url === 'string' ? s.url : null
  const argumen =
    jenis === 'stdio' && Array.isArray(s?.args)
      ? s.args.filter((a): a is string => typeof a === 'string')
      : []
  const env: EnvCliMcp[] = envMentahDari(isi).map((e) => ({
    kunci: e.kunci,
    nilai: e.rahasia ? null : e.nilai,
    rahasia: e.rahasia
  }))
  return { jenis, perintah, argumen, url, env }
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
  hasil: EntriServerCli[],
  terlihat: Set<string>
): void {
  const isi = objek(servers)
  if (isi === null) return
  for (const [nama, entri] of Object.entries(isi)) {
    const kunci = nama.toLowerCase()
    if (terlihat.has(kunci)) continue
    terlihat.add(kunci)
    hasil.push({ nama, sumber, isi: entri })
  }
}

/** Semua server dari `~/.claude.json` (global + proyek) dan `<folder>/.mcp.json`, tanpa duplikat. */
export function entriServerCli(opsi: OpsiDariCli = {}): EntriServerCli[] {
  const baca = opsi.bacaBerkas ?? bacaAsli
  const home = opsi.home ?? homedir()
  const hasil: EntriServerCli[] = []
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

/** Daftar untuk layar pengaturan: ringkasan + isian tanpa nilai rahasia. */
export function serverDariCli(opsi: OpsiDariCli = {}): McpDariCli[] {
  return entriServerCli(opsi).map((e) => {
    const { jenis, ringkas } = ringkasServerCli(e.isi)
    return { nama: e.nama, sumber: e.sumber, jenis, ringkas, isian: isianTampilDari(e.isi) }
  })
}

/**
 * Isian satu server CLI **dengan nilai env apa adanya**. Hanya boleh dipakai di main:
 * pemanggilnya langsung memindahkan nilai rahasia ke Credential Manager.
 */
export function isianMentahServerCli(
  nama: string,
  opsi: OpsiDariCli = {}
): IsianMentahServerCli | null {
  const cari = nama.trim().toLowerCase()
  const entri = entriServerCli(opsi).find((e) => e.nama.toLowerCase() === cari)
  if (entri === undefined) return null
  const { jenis } = ringkasServerCli(entri.isi)
  const s = objek(entri.isi) as IsiServerCli | null
  return {
    nama: entri.nama,
    sumber: entri.sumber,
    jenis,
    perintah: jenis === 'stdio' && typeof s?.command === 'string' ? s.command : null,
    argumen:
      jenis === 'stdio' && Array.isArray(s?.args)
        ? s.args.filter((a): a is string => typeof a === 'string')
        : [],
    url: jenis === 'http' && typeof s?.url === 'string' ? s.url : null,
    env: envMentahDari(entri.isi)
  }
}
