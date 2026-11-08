/**
 * Galat login Claude (T-108). Murni, dipakai main dan renderer.
 *
 * Bentuk asli (direkam dari `claude` 2.1.x saat token dicabut): event `assistant` sintetis dengan
 * `error: "authentication_failed"`, `is_api_error_message: true`, `api_error_status: 401`, dan teks
 * "Failed to authenticate: OAuth token revoked. Please log in again …".
 */

/** Hasil satu kali jalan `claude auth login` (K-03: hanya binary resmi, Fungu tak menyentuh token). */
export type HasilLoginClaude = 'berhasil' | 'gagal' | 'batal'

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Apakah event mentah dari CLI berarti "belum login / token ditolak"? */
export function galatLoginClaude(mentah: unknown): boolean {
  if (!adalahObjek(mentah)) return false
  if (mentah.error === 'authentication_failed') return true
  return mentah.is_api_error_message === true && mentah.api_error_status === 401
}

/** Tautan sign-in dari keluaran `claude auth login` (dicetak bila browser tidak terbuka sendiri). */
export function tautanLogin(keluaran: string): string | null {
  const cocok = /https:\/\/[^\s"'<>]+/.exec(keluaran)
  return cocok ? cocok[0] : null
}
