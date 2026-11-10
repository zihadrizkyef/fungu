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

/** Kunci env/header yang namanya mengandung ini dianggap rahasia (T-168). */
const POLA_KUNCI_RAHASIA = /TOKEN|KEY|SECRET|PASS|CREDENTIAL|AUTH/i

/**
 * `GITHUB_TOKEN`, `X-Api-Key`, `Authorization` → rahasia: nilainya masuk Credential
 * Manager, bukan database (K-24).
 */
export function kunciRahasiaMcp(kunci: string): boolean {
  return POLA_KUNCI_RAHASIA.test(kunci.replace(/[-_\s]/g, ''))
}

/** Bentuk nama yang sah menurut `POLA_NAMA_MCP`; dipakai sebelum menyimpan (T-168). */
export function sanitasiNamaMcp(teks: string): string {
  const bersih = teks
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 41)
    .replace(/[-_]+$/, '')
  return bersih === '' ? 'server' : bersih
}

/**
 * Nama yang belum dipakai: kalau bentrok, diberi akhiran `-2`, `-3`, …
 * `dipakai` dibandingkan tanpa peduli huruf besar/kecil (T-168).
 */
export function namaUnikMcp(nama: string, dipakai: Iterable<string>): string {
  const terpakai = new Set([...dipakai].map((n) => n.trim().toLowerCase()))
  const dasar = sanitasiNamaMcp(nama)
  if (!terpakai.has(dasar)) return dasar
  for (let i = 2; i < 1000; i += 1) {
    const akhiran = `-${i}`
    const calon = `${dasar.slice(0, 41 - akhiran.length).replace(/[-_]+$/, '')}${akhiran}`
    if (!terpakai.has(calon)) return calon
  }
  return dasar
}
