/**
 * Logika murni menu pemicu di kotak tulis (T-106): `/` untuk perintah, skill, dan plugin; `@`
 * untuk berkas di folder kerja. Tidak menyentuh DOM, jadi gampang dites.
 */
import type { PerintahClaude } from '@shared/tipe'

export type JenisPemicu = '/' | '@'

export interface Pemicu {
  jenis: JenisPemicu
  /** Posisi karakter pemicu (`/` atau `@`) di dalam teks. */
  awal: number
  /** Teks setelah pemicu sampai kursor, mis. `rev` untuk `/rev`. */
  kueri: string
}

/**
 * Cari pemicu pada kata tempat kursor berada. `@` boleh di awal teks atau setelah spasi/baris
 * baru; `/` hanya di awal pesan (seperti di Claude Code), jadi `src/a` atau `1/2` tidak memicu.
 */
export function bacaPemicu(teks: string, kursor: number): Pemicu | null {
  const sebelum = teks.slice(0, kursor)
  const m = /(^|\s)([/@])([^\s]*)$/.exec(sebelum)
  if (m === null) return null
  const awal = kursor - m[3]!.length - 1
  const jenis = m[2] as JenisPemicu
  if (jenis === '/' && teks.slice(0, awal).trim() !== '') return null
  return { jenis, awal, kueri: m[3]! }
}

/** Ganti `/kueri` atau `@kueri` dengan pilihan, lalu beri satu spasi dan letakkan kursor sesudahnya. */
export function sisipkanPilihan(
  teks: string,
  pemicu: Pemicu,
  kursor: number,
  pilihan: string
): { teks: string; kursor: number } {
  const sisip = `${pemicu.jenis}${pilihan} `
  return {
    teks: teks.slice(0, pemicu.awal) + sisip + teks.slice(kursor),
    kursor: pemicu.awal + sisip.length
  }
}

export const URUTAN_GRUP: readonly PerintahClaude['grup'][] = ['perintah', 'skill', 'plugin']

export const LABEL_GRUP: Record<PerintahClaude['grup'], string> = {
  perintah: 'Perintah',
  skill: 'Skill',
  plugin: 'Plugin'
}

/** Saring perintah menurut kueri (nama atau deskripsi) dan kelompokkan: Perintah, Skill, Plugin. */
export function saringPerintah(daftar: readonly PerintahClaude[], kueri: string): PerintahClaude[] {
  const q = kueri.trim().toLowerCase()
  const skor = (p: PerintahClaude): number => {
    if (q === '') return 0
    const nama = p.nama.toLowerCase()
    // Untuk perintah plugin, nama setelah titik dua juga dihitung awalan (`/debug` → `eng:debug`).
    const pendek = nama.slice(nama.indexOf(':') + 1)
    if (nama.startsWith(q) || pendek.startsWith(q)) return 0
    if (nama.includes(q)) return 1
    if (p.deskripsi.toLowerCase().includes(q)) return 2
    return -1
  }
  return daftar
    .map((p) => ({ p, s: skor(p) }))
    .filter((x) => x.s >= 0)
    .sort(
      (a, b) =>
        URUTAN_GRUP.indexOf(a.p.grup) - URUTAN_GRUP.indexOf(b.p.grup) ||
        a.s - b.s ||
        a.p.nama.localeCompare(b.p.nama)
    )
    .map((x) => x.p)
}

/** Pisahkan jalur berkas jadi nama (ditebalkan) dan folder (redup). */
export function pecahJalur(jalur: string): { nama: string; folder: string } {
  const i = jalur.lastIndexOf('/')
  return { nama: jalur.slice(i + 1), folder: jalur.slice(0, i + 1) }
}

/** Pecah `teks` jadi bagian sebelum, yang cocok, dan sesudah kueri untuk disorot; tanpa cocok: satu bagian. */
export function sorotKueri(teks: string, kueri: string): [string, string, string] {
  const i = kueri === '' ? -1 : teks.toLowerCase().indexOf(kueri.toLowerCase())
  if (i < 0) return [teks, '', '']
  return [teks.slice(0, i), teks.slice(i, i + kueri.length), teks.slice(i + kueri.length)]
}
