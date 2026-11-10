/**
 * Aturan nama & cakupan folder server MCP, dipakai bersama oleh main dan renderer (T-140).
 * Nama server jadi awalan nama tool (`mcp__<nama>__<tool>`), jadi bentuknya dibatasi ketat.
 */

export const POLA_NAMA_MCP = /^[a-z0-9][a-z0-9_-]{0,40}$/

/** `null` = nama sah; selain itu pesan siap tampil. */
export function pesanNamaMcp(nama: string): string | null {
  const bersih = nama.trim()
  if (bersih === '') return 'Nama server belum diisi.'
  if (!POLA_NAMA_MCP.test(bersih)) {
    return 'Nama server hanya huruf kecil, angka, “-”, dan “_”, maksimal 41 karakter.'
  }
  return null
}

/** Kunci pembanding folder: slash seragam, huruf kecil di Windows. */
export function kunciFolderMcp(jalur: string): string {
  const seragam = jalur.trim().replace(/\\/g, '/').replace(/\/+$/, '')
  return process.platform === 'win32' ? seragam.toLowerCase() : seragam
}
