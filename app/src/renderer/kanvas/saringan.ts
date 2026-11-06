/** Keadaan saringan kanvas (T-026). Semua mati secara bawaan. */
export interface Saringan {
  fokus: boolean
  beres: boolean
  perlu: boolean
}

export const SARINGAN_AWAL: Saringan = { fokus: false, beres: false, perlu: false }

/** Berapa saringan yang sedang menyala (lencana tombol Tampilan, T-089). */
export function jumlahAktif(s: Saringan): number {
  return (s.fokus ? 1 : 0) + (s.beres ? 1 : 0) + (s.perlu ? 1 : 0)
}
