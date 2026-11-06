/** Aturan tema terang/gelap (T-027, T-093). Fungsi murni, tanpa DOM. */

export type Tema = 'terang' | 'gelap'

/** Tema aplikasi selalu mengikuti tema sistem operasi (`prefers-color-scheme`). */
export function temaSistem(sistemGelap: boolean): Tema {
  return sistemGelap ? 'gelap' : 'terang'
}
