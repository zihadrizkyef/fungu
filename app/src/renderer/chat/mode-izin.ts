/** Mode izin per chat (T-102). Disimpan di `sesi.mode_izin`; main meneruskannya ke engine. */
import type { JenisProvider } from '@shared/tipe'

export type ModeIzin = 'auto' | 'tanya_dulu' | 'terima_edit' | 'rencana' | 'bypass'

/** Urutan dan nama mengikuti menu mode Claude: Auto, Manual, Accept edits, Plan, Bypass. */
export const DAFTAR_MODE_IZIN: readonly ModeIzin[] = [
  'auto',
  'tanya_dulu',
  'terima_edit',
  'rencana',
  'bypass'
]

/**
 * Mode untuk provider yang alatnya dijalankan loop Fungu sendiri (`openai_compat`).
 * Bypass tidak ditawarkan karena artinya sama dengan Auto di loop ini (T-114).
 */
export const DAFTAR_MODE_IZIN_LOOP: readonly ModeIzin[] = [
  'auto',
  'tanya_dulu',
  'terima_edit',
  'rencana'
]

export const MODE_IZIN: Record<ModeIzin, { nama: string }> = {
  auto: { nama: 'Auto' },
  tanya_dulu: { nama: 'Manual' },
  terima_edit: { nama: 'Accept edits' },
  rencana: { nama: 'Plan' },
  bypass: { nama: 'Bypass permissions' }
}

/** Nilai tak dikenal (mis. data lama) dianggap "Tanya dulu", sama seperti yang dilakukan main. */
export function bacaModeIzin(nilai: string | null | undefined): ModeIzin {
  return (DAFTAR_MODE_IZIN as readonly string[]).includes(nilai ?? '')
    ? (nilai as ModeIzin)
    : 'tanya_dulu'
}

/**
 * Mode yang bisa dipilih untuk provider ini; kosong = provider belum punya aturan izin
 * (chip mode izin tidak ditampilkan). `sekarang` ikut ditampilkan bila warisan grup memakai
 * mode yang tidak ada di daftar, supaya chip tidak menunjuk pilihan yang hilang.
 */
export function daftarModeIzin(
  jenis: JenisProvider | null | undefined,
  sekarang?: ModeIzin
): readonly ModeIzin[] {
  if (jenis === 'cli_claude' || jenis === 'cli_claude_custom') return DAFTAR_MODE_IZIN
  if (jenis !== 'openai_compat') return []
  return sekarang !== undefined && !DAFTAR_MODE_IZIN_LOOP.includes(sekarang)
    ? DAFTAR_MODE_IZIN
    : DAFTAR_MODE_IZIN_LOOP
}
