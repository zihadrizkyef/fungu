/**
 * Mode izin per chat (T-102): satu daftar untuk semua provider, disimpan di `sesi.mode_izin`.
 * Tiap adapter menerjemahkannya sendiri: CLI Claude/commandcode lewat `--permission-mode`,
 * loop bawaan Fungu (`openai_compat`) lewat `keputusanIzin` (T-114).
 */
export type ModeIzinSesi = 'auto' | 'tanya_dulu' | 'terima_edit' | 'rencana' | 'bypass'

export const MODE_IZIN_SESI: readonly ModeIzinSesi[] = [
  'auto',
  'tanya_dulu',
  'terima_edit',
  'rencana',
  'bypass'
]

/** Nilai tak dikenal (data lama, provider lain) dianggap "Tanya dulu", sama seperti yang dilakukan IPC. */
export function bacaModeIzinSesi(nilai: string | null | undefined): ModeIzinSesi {
  return (MODE_IZIN_SESI as readonly string[]).includes(nilai ?? '')
    ? (nilai as ModeIzinSesi)
    : 'tanya_dulu'
}
