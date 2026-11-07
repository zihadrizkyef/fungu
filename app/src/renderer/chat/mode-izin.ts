/** Mode izin per chat Claude (T-102). Disimpan di `sesi.mode_izin`; main meneruskannya ke CLI. */
export type ModeIzin = 'auto' | 'tanya_dulu' | 'terima_edit' | 'rencana' | 'bypass'

/** Urutan dan nama mengikuti menu mode Claude: Auto, Manual, Accept edits, Plan, Bypass. */
export const DAFTAR_MODE_IZIN: readonly ModeIzin[] = [
  'auto',
  'tanya_dulu',
  'terima_edit',
  'rencana',
  'bypass'
]

export const MODE_IZIN: Record<ModeIzin, { ikon: string; nama: string }> = {
  auto: { ikon: '✨', nama: 'Auto' },
  tanya_dulu: { ikon: '🙋', nama: 'Manual' },
  terima_edit: { ikon: '✏️', nama: 'Accept edits' },
  rencana: { ikon: '🗺️', nama: 'Plan' },
  bypass: { ikon: '⚡', nama: 'Bypass permissions' }
}

/** Nilai tak dikenal (mis. data lama) dianggap "Tanya dulu", sama seperti yang dilakukan main. */
export function bacaModeIzin(nilai: string | null | undefined): ModeIzin {
  return (DAFTAR_MODE_IZIN as readonly string[]).includes(nilai ?? '')
    ? (nilai as ModeIzin)
    : 'tanya_dulu'
}
