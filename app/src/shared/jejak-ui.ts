/**
 * Jejak UI (T-111): catatan kejadian di tampilan (toast, klik tombol, aksi yang ditolak) untuk bedah chat.
 * Renderer menulisnya lewat `console.warn` berawalan `AWALAN_JEJAK_UI`; proses utama sudah menangkap
 * console renderer dan memindahkannya ke log harian sebagai sumber `ui` (atau `ui chat #id`).
 */
export const AWALAN_JEJAK_UI = '[jejak-ui]'

export interface JejakUi {
  /** Jenis kejadian, mis. `toast`, `beres`, `beres-ditolak`. */
  aksi: string
  /** Chat yang dituju, kalau ada. Dipakai `bedah-chat.js` untuk menyaring jejak per chat. */
  chatId: number | null
  /** Penjelasan singkat dan data pendukung (angka/boolean saja, bukan isi chat). */
  rinci: string
}

/** Susun pesan console. Rinci berupa pasangan kunci=nilai supaya enak dibaca di log. */
export function susunJejakUi(
  aksi: string,
  chatId: number | null,
  rinci: Record<string, string | number | boolean | null> | string = ''
): string {
  const teks =
    typeof rinci === 'string'
      ? rinci
      : Object.entries(rinci)
          .map(([k, v]) => `${k}=${v === null ? '-' : String(v)}`)
          .join(' ')
  return [AWALAN_JEJAK_UI, chatId === null ? '-' : `#${chatId}`, aksi, teks].join(' ').trimEnd()
}

/** Kebalikan `susunJejakUi`; `null` kalau pesan itu bukan jejak UI. */
export function bacaJejakUi(pesan: string): JejakUi | null {
  if (!pesan.startsWith(`${AWALAN_JEJAK_UI} `)) return null
  const cocok = /^(-|#\d+) (\S+)(?: ([\s\S]*))?$/.exec(pesan.slice(AWALAN_JEJAK_UI.length + 1))
  if (!cocok) return null
  return {
    chatId: cocok[1] === '-' ? null : Number(cocok[1].slice(1)),
    aksi: cocok[2],
    rinci: cocok[3] ?? ''
  }
}

/** Catat satu jejak dari renderer. Tidak pernah melempar. */
export function jejakUi(
  aksi: string,
  chatId: number | null,
  rinci: Record<string, string | number | boolean | null> | string = ''
): void {
  try {
    console.warn(susunJejakUi(aksi, chatId, rinci))
  } catch {
    // jejak yang gagal tidak boleh mengganggu aksi user
  }
}
