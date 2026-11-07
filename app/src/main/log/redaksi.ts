/**
 * Samarkan rahasia sebelum teks masuk berkas log (murni). Log dibaca agent untuk debugging,
 * jadi kunci API, token, dan sandi tidak boleh pernah tertulis (K-24, AGENTS.md).
 * Daftar ini sengaja berhati-hati: lebih baik menyamarkan terlalu banyak daripada kebocoran.
 */
const MASKER = '[disamarkan]'

const ATURAN: readonly { cari: RegExp; ganti: string | ((...a: string[]) => string) }[] = [
  // Kunci berawalan umum: sk-…, sk-ant-…, ghp_…, xoxb-…
  { cari: /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{12,}/g, ganti: `sk-${MASKER}` },
  { cari: /\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{12,}/g, ganti: `gh_${MASKER}` },
  { cari: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, ganti: `xox-${MASKER}` },
  { cari: /\bAKIA[0-9A-Z]{16}\b/g, ganti: `AKIA${MASKER}` },
  // Header / skema otorisasi
  { cari: /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, ganti: `$1 ${MASKER}` },
  // JWT
  { cari: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, ganti: `jwt.${MASKER}` },
  // pasangan kunci=nilai atau "kunci": "nilai" untuk nama yang jelas rahasia
  {
    cari: /((?:api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|passwd|sandi|authorization|credential)["']?\s*[:=]\s*["']?)[^\s"',;}&]+/gi,
    ganti: `$1${MASKER}`
  },
  // Kata sandi di dalam URL: skema://pengguna:sandi@host
  { cari: /(\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:)[^\s/@]+@/gi, ganti: `$1${MASKER}@` }
]

export function samarkanRahasia(teks: string): string {
  let hasil = teks
  for (const { cari, ganti } of ATURAN) {
    hasil = hasil.replace(cari, ganti as string)
  }
  return hasil
}
