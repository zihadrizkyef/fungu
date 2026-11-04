/** Aturan tema terang/gelap (T-027). Fungsi murni, tanpa DOM. */

export type Tema = 'terang' | 'gelap'

/** Kunci penyimpanan pilihan tema. */
export const KUNCI_TEMA = 'fungu-tema'

/** Tema dari nilai tersimpan; apa pun selain 'gelap' dianggap terang. */
export function temaDari(nilai: string | null): Tema {
  return nilai === 'gelap' ? 'gelap' : 'terang'
}

/** Tema setelah tombol ditekan. */
export function temaBerikut(t: Tema): Tema {
  return t === 'terang' ? 'gelap' : 'terang'
}

/** Label tombol: menyebut tema tujuan, bukan tema sekarang. */
export function labelTema(t: Tema): string {
  return t === 'terang' ? '🌙 Gelap' : '☀️ Terang'
}

/** Kalimat bantuan tombol, untuk pembaca layar dan tooltip. */
export function judulTema(t: Tema): string {
  return t === 'terang' ? 'Ganti ke mode gelap' : 'Ganti ke mode terang'
}
