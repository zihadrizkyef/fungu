/**
 * Env untuk menjalankan binary `claude` terhadap gateway milik provider custom (K-31, T-075).
 * Murni: tidak menyentuh proses, disk, atau DB, jadi mudah dites.
 */

export interface BahanEnvCustom {
  /** Base URL lane Anthropic, mis. `https://ai.databyte.co.id/anthropic`. */
  baseUrl: string
  /** Kunci API yang sudah didekripsi dari `rahasia.bin`. */
  kunci: string
  /** Nama model persis seperti yang dikenal gateway. */
  model: string
  /** Batas konteks model (token); kosong = ikut gateway. */
  konteks?: number | null
  /** Env induk yang diwarisi; default `process.env` (bisa diganti di test). */
  envInduk?: NodeJS.ProcessEnv
}

/**
 * Variabel yang selalu dibuang dari env induk: semuanya bisa menunjuk gateway lain, model lain,
 * atau langganan Claude user (K-03). Yang dipakai hanya yang diisi Fungu sendiri.
 */
const AWALAN_DIBUANG = ['ANTHROPIC_', 'CLAUDE_CODE_', 'CLAUDE_'] as const

/**
 * Base URL yang dimengerti CLI: tanpa `/` di ujung dan tanpa `/v1`, karena CLI sendiri yang
 * menambahkan `/v1/messages`.
 */
export function baseUrlCli(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '').replace(/\/v1$/i, '')
}

/**
 * Env per proses untuk provider custom. Semua model (utama, opus/sonnet/haiku, dan model cepat
 * untuk tugas latar) diarahkan ke model pilihan user supaya tidak ada permintaan yang menembak
 * model lain di gateway itu.
 */
export function envProviderCustom(bahan: BahanEnvCustom): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...(bahan.envInduk ?? process.env) }
  for (const nama of Object.keys(env)) {
    const besar = nama.toUpperCase()
    if (AWALAN_DIBUANG.some((awalan) => besar.startsWith(awalan))) delete env[nama]
  }

  const model = bahan.model.trim()
  env.ANTHROPIC_BASE_URL = baseUrlCli(bahan.baseUrl)
  env.ANTHROPIC_AUTH_TOKEN = bahan.kunci
  env.ANTHROPIC_API_KEY = bahan.kunci
  env.ANTHROPIC_MODEL = model
  env.ANTHROPIC_DEFAULT_OPUS_MODEL = model
  env.ANTHROPIC_DEFAULT_SONNET_MODEL = model
  env.ANTHROPIC_DEFAULT_HAIKU_MODEL = model
  env.ANTHROPIC_SMALL_FAST_MODEL = model
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1'
  if (typeof bahan.konteks === 'number' && bahan.konteks > 0) {
    env.CLAUDE_CODE_MAX_CONTEXT_TOKENS = String(Math.round(bahan.konteks))
  }
  return env
}
