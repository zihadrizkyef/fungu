/** Mode izin per chat Claude (T-102). Disimpan di `sesi.mode_izin`; main meneruskannya ke CLI. */
export type ModeIzin = 'tanya_dulu' | 'terima_edit' | 'rencana'

export const DAFTAR_MODE_IZIN: readonly ModeIzin[] = ['tanya_dulu', 'terima_edit', 'rencana']

export const MODE_IZIN: Record<ModeIzin, { ikon: string; nama: string }> = {
  tanya_dulu: { ikon: '🙋', nama: 'Tanya dulu' },
  terima_edit: { ikon: '✏️', nama: 'Auto-terima edit' },
  rencana: { ikon: '🗺️', nama: 'Rencana' }
}

/** Nilai tak dikenal (mis. data lama) dianggap "Tanya dulu", sama seperti yang dilakukan main. */
export function bacaModeIzin(nilai: string | null | undefined): ModeIzin {
  return (DAFTAR_MODE_IZIN as readonly string[]).includes(nilai ?? '')
    ? (nilai as ModeIzin)
    : 'tanya_dulu'
}
