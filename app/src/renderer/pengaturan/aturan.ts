/** Logika murni layar "Sumber AI" (T-040): baca/tulis jumlah token dan label kecil. */
import type { ModelMasuk } from '@shared/tipe'

/** Batas token yang masuk akal; angka lebih besar hampir pasti salah ketik. */
export const BATAS_TOKEN = 10_000_000

/**
 * Teks angka token dari user: "200k", "1.5m", "128.000", atau "200000".
 * `null` = kosong (tidak diisi, berarti ikut provider).
 */
export function uraiToken(teks: string): number | null {
  let bersih = teks.trim().toLowerCase().replace(/[\s_]/g, '')
  if (bersih === '') return null
  // "128.000" = pemisah ribuan; "1.5m"/"1,5m" = desimal.
  if (/^\d{1,3}(?:\.\d{3})+$/.test(bersih)) bersih = bersih.replace(/\./g, '')
  else bersih = bersih.replace(',', '.')
  const cocok = /^(\d+(?:\.\d+)?)(k|m|jt)?$/.exec(bersih)
  if (!cocok) return Number.NaN
  const angka = Number(cocok[1])
  const satuan = cocok[2]
  const nilai = angka * (satuan === 'm' ? 1_000_000 : satuan ? 1000 : 1)
  return Number.isFinite(nilai) ? Math.round(nilai) : Number.NaN
}

/** Tampilan ringkas jumlah token: 200000 → "200k", 1500000 → "1,5m". */
export function tampilToken(n: number | null): string {
  if (n === null || n <= 0) return ''
  if (n >= 1_000_000) return `${Number((n / 1_000_000).toFixed(1)).toLocaleString('id-ID')}m`
  if (n >= 1000) return `${Number((n / 1000).toFixed(1)).toLocaleString('id-ID')}k`
  return String(n)
}

/** Alasan satu baris model tidak sah, atau `null` kalau boleh disimpan. */
export function alasanModel(b: {
  nama: string
  konteks: number | null
  keluaran: number | null
}): string | null {
  if (b.nama.trim() === '') return 'Nama model masih kosong.'
  for (const [label, nilai] of [
    ['Konteks', b.konteks],
    ['Keluaran', b.keluaran]
  ] as const) {
    if (nilai === null) continue
    if (!Number.isFinite(nilai) || nilai < 1) return `${label} harus angka, mis. 200k.`
    if (nilai > BATAS_TOKEN) return `${label} terlalu besar (maks 10 juta token).`
  }
  return null
}

/** Teks "low, med, high" → ['low','med','high']. Level bebas: tiap penyedia beda nama. */
export function uraiLevelEffort(teks: string): string[] {
  const hasil: string[] = []
  for (const bagian of teks.split(/[,;\n]/)) {
    const bersih = bagian.trim().toLowerCase()
    if (bersih !== '' && !hasil.includes(bersih)) hasil.push(bersih)
  }
  return hasil
}

/** Kebalikannya, untuk ditampilkan di kolom isian. */
export function tampilLevelEffort(level: string[]): string {
  return level.join(', ')
}

/** Ubah baris isian jadi data kirim; mengembalikan pesan galat pertama yang ditemukan. */
export function susunModel(
  baris: { nama: string; konteks: string; keluaran: string; effort: string }[]
): { model: ModelMasuk[] } | { galat: string } {
  const hasil: ModelMasuk[] = []
  const nama = new Set<string>()
  for (const [i, b] of baris.entries()) {
    const konteks = uraiToken(b.konteks)
    const keluaran = uraiToken(b.keluaran)
    const alasan = alasanModel({ nama: b.nama, konteks, keluaran })
    if (alasan) return { galat: `Model ke-${i + 1}: ${alasan}` }
    const bersih = b.nama.trim()
    if (nama.has(bersih)) return { galat: `Model “${bersih}” ditulis dua kali.` }
    nama.add(bersih)
    const level = uraiLevelEffort(b.effort)
    if (level.length > 8) return { galat: `Model “${bersih}”: effort maksimal 8 level.` }
    if (level.some((l) => l.length > 24)) {
      return { galat: `Model “${bersih}”: satu level effort maksimal 24 huruf.` }
    }
    hasil.push({ nama: bersih, konteks, keluaran, effort: level })
  }
  return { model: hasil }
}

/** Label kecil di kartu provider: "3 model" atau "belum ada model". */
export function labelModel(jumlah: number): string {
  return jumlah === 0 ? 'belum ada model' : `${jumlah} model`
}

/** Pesan galat dari main sudah berbahasa Indonesia; buang bungkus IPC-nya. */
export function pesanGalat(err: unknown): string {
  return (err instanceof Error ? err.message : String(err))
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
}
