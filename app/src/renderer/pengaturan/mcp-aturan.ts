/**
 * Logika murni layar "Server MCP" (T-140): ringkasan baris, status, dan bentuk draf isian.
 * Tidak menyentuh React atau `window.fungu`, jadi bisa dites langsung.
 */

import { pesanNamaMcp } from '@shared/mcp'
import type { EnvTampil, HasilUjiMcp, McpServerMasuk, McpServerTampil } from '@shared/tipe'

/** Nama folder terakhir dari path Windows/POSIX, untuk label cakupan. */
export function namaFolder(jalur: string): string {
  const bersih = jalur.trim().replace(/[\\/]+$/, '')
  const bagian = bersih.split(/[\\/]/)
  return bagian[bagian.length - 1] || bersih
}

/** Label cakupan: "global" atau nama folder kerjanya. */
export function labelCakupan(folderKerja: string | null): string {
  return folderKerja === null || folderKerja.trim() === '' ? 'global' : namaFolder(folderKerja)
}

/** Baris kiri: "stdio · 14 tool · global". */
export function ringkasMcp(server: McpServerTampil): string {
  const jenis = server.jenis === 'http' ? 'HTTP' : 'stdio'
  const alat = server.uji?.ok ? ` · ${server.uji.alat.length} tool` : ''
  return `${jenis}${alat} · ${labelCakupan(server.folder_kerja)}`
}

/** Warna titik status di daftar kiri. */
export type StatusMcp = 'siap' | 'gagal' | 'mati' | 'belum'

export function statusMcp(server: McpServerTampil): StatusMcp {
  if (!server.aktif) return 'mati'
  if (server.uji === null) return 'belum'
  return server.uji.ok ? 'siap' : 'gagal'
}

/** Keterangan status untuk kepala panel. */
export function teksStatusMcp(server: McpServerTampil): string {
  const status = statusMcp(server)
  if (status === 'mati') return 'Dimatikan'
  if (status === 'belum') return 'Belum dites'
  if (status === 'siap') return 'Tersambung'
  return 'Gagal dites'
}

/** Satu baris env di isian; rahasia yang sudah ada tidak pernah dikirim balik ke UI. */
export interface BarisEnvDraf {
  kunci: string
  nilai: string
  rahasia: boolean
  /** Nilai rahasia sudah tersimpan (tidak perlu diketik ulang). */
  ada: boolean
}

export interface DrafMcp {
  id: number | null
  nama: string
  jenis: 'stdio' | 'http'
  perintah: string
  argumen: string
  url: string
  env: BarisEnvDraf[]
  folder_kerja: string | null
  aktif: boolean
}

export function envKeDraf(env: readonly EnvTampil[]): BarisEnvDraf[] {
  return env.map((e) => ({
    kunci: e.kunci,
    nilai: e.nilai ?? '',
    rahasia: e.rahasia,
    ada: e.ada_nilai
  }))
}

/** Draf kosong untuk server baru. */
export function drafBaru(): DrafMcp {
  return {
    id: null,
    nama: '',
    jenis: 'stdio',
    perintah: 'npx',
    argumen: '',
    url: '',
    env: [],
    folder_kerja: null,
    aktif: true
  }
}

/** Draf dari server yang sudah tersimpan (untuk disunting). */
export function drafDari(server: McpServerTampil): DrafMcp {
  return {
    id: server.id,
    nama: server.nama,
    jenis: server.jenis,
    perintah: server.perintah ?? '',
    argumen: server.argumen.join('\n'),
    url: server.url ?? '',
    env: envKeDraf(server.env),
    folder_kerja: server.folder_kerja,
    aktif: server.aktif
  }
}

/** Argumen ditulis satu per baris; baris kosong dibuang. */
export function uraiArgumen(teks: string): string[] {
  return teks
    .split(/\r?\n/)
    .map((b) => b.trim())
    .filter((b) => b !== '')
}

/**
 * Draf isian → data kirim. Mengembalikan pesan galat pertama supaya UI bisa menunjuk
 * isian yang salah tanpa menunggu balasan main.
 */
export function susunDrafMcp(draf: DrafMcp): { masuk: McpServerMasuk } | { galat: string } {
  const nama = draf.nama.trim().toLowerCase()
  const pesan = pesanNamaMcp(nama)
  if (pesan !== null) return { galat: pesan }
  if (draf.jenis === 'stdio' && draf.perintah.trim() === '') {
    return { galat: 'Server stdio butuh perintah, mis. “npx”.' }
  }
  if (draf.jenis === 'http' && draf.url.trim() === '') {
    return { galat: 'Server HTTP butuh URL, mis. “https://mcp.contoh.com/mcp”.' }
  }
  const env = draf.env
    .map((e) => ({
      kunci: e.kunci.trim(),
      // Rahasia tanpa nilai baru = jangan sentuh nilai tersimpan.
      nilai: e.rahasia && e.nilai.trim() === '' ? null : e.nilai.trim(),
      rahasia: e.rahasia
    }))
    .filter((e) => e.kunci !== '')
  return {
    masuk: {
      id: draf.id,
      nama,
      jenis: draf.jenis,
      perintah: draf.jenis === 'stdio' ? draf.perintah.trim() : null,
      argumen: draf.jenis === 'stdio' ? uraiArgumen(draf.argumen) : [],
      url: draf.jenis === 'http' ? draf.url.trim() : null,
      env,
      folder_kerja: draf.folder_kerja,
      aktif: draf.aktif
    }
  }
}

/** Teks keterangan hasil tes: "8 tool · 0,41 dtk · protokol 2025-06-18". */
export function ringkasUjiMcp(uji: HasilUjiMcp): string {
  const detik = `${(uji.lama_ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} dtk`
  if (!uji.ok) return uji.pesan ?? 'Tes gagal.'
  const alat = `${uji.alat.length} tool`
  const protokol = uji.protokol === null ? '' : ` · protokol ${uji.protokol}`
  return `${alat} · ${detik}${protokol}`
}

/** Tool yang ditampilkan di kotak hasil: sebagian saja, sisanya dihitung. */
export const BATAS_TOOL_TAMPIL = 8

export function toolTampil(uji: HasilUjiMcp): { tampil: string[]; sisa: number } {
  return {
    tampil: uji.alat.slice(0, BATAS_TOOL_TAMPIL),
    sisa: Math.max(0, uji.alat.length - BATAS_TOOL_TAMPIL)
  }
}

/** Nama tool dirapikan untuk tampilan: `mcp__github__create_issue` → `create_issue`. */
export function namaToolPendek(nama: string): string {
  const bagian = nama.split('__')
  return bagian.length >= 3 ? bagian[bagian.length - 1] : nama
}
