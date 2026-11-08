/**
 * Pencarian berkas untuk menu `@` di komposer (T-106). Hanya membaca nama (isi berkas tidak
 * dibuka) dan tidak pernah keluar dari folder kerja.
 */
import fs from 'node:fs'
import path from 'node:path'

/** Folder yang tidak berguna untuk disebut ke agent dan sering berisi ribuan berkas. */
export const FOLDER_DILEWATI: ReadonlySet<string> = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'release',
  '.next',
  '.cache',
  '.venv',
  '__pycache__',
  'coverage'
])

export const BATAS_BERKAS_DIPINDAI = 8000
export const BATAS_HASIL_BERKAS = 30
const BATAS_KEDALAMAN = 8

/** Daftar jalur relatif (tanda `/`) di bawah `folder`, urut abjad per folder, dipotong di batas. */
export function pindaiBerkas(folder: string, batas = BATAS_BERKAS_DIPINDAI): string[] {
  const hasil: string[] = []
  const kunjungi = (dir: string, awalan: string, dalam: number): void => {
    if (hasil.length >= batas || dalam > BATAS_KEDALAMAN) return
    let isi: fs.Dirent[]
    try {
      isi = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    isi.sort((a, b) => a.name.localeCompare(b.name))
    for (const e of isi) {
      if (hasil.length >= batas) return
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) {
        if (FOLDER_DILEWATI.has(e.name)) continue
        kunjungi(path.join(dir, e.name), `${awalan}${e.name}/`, dalam + 1)
      } else if (e.isFile()) {
        hasil.push(`${awalan}${e.name}`)
      }
    }
  }
  kunjungi(folder, '', 0)
  return hasil
}

/**
 * Saring dan urutkan: nama berkas yang diawali kueri dulu, lalu nama yang memuatnya, lalu
 * jalur yang memuatnya; di dalam kelompok yang sama, jalur lebih pendek dulu.
 */
export function cocokkanBerkas(
  semua: readonly string[],
  kueri: string,
  maks = BATAS_HASIL_BERKAS
): string[] {
  const q = kueri.trim().toLowerCase().replaceAll('\\', '/')
  if (q === '') return semua.slice(0, maks)
  const skor = (jalur: string): number => {
    const j = jalur.toLowerCase()
    const nama = j.slice(j.lastIndexOf('/') + 1)
    if (nama.startsWith(q)) return 0
    if (nama.includes(q)) return 1
    if (j.includes(q)) return 2
    return -1
  }
  return semua
    .map((jalur) => ({ jalur, s: skor(jalur) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.jalur.length - b.jalur.length)
    .slice(0, maks)
    .map((x) => x.jalur)
}
