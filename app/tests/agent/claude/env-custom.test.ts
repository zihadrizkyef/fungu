/** Uji env provider custom lewat Claude CLI (K-31, T-075). Murni: tanpa proses dan tanpa disk. */
import { describe, expect, it } from 'vitest'
import { baseUrlCli, envProviderCustom } from '../../../src/main/agent/claude/env-custom'

const dasar = { baseUrl: 'https://g.test/anthropic', kunci: 'k-1', model: 'MiniMax-M3' }

describe('env provider custom', () => {
  it('base URL dibersihkan: tanpa garis miring di ujung dan tanpa /v1', () => {
    expect(baseUrlCli('https://ai.databyte.co.id/anthropic/')).toBe(
      'https://ai.databyte.co.id/anthropic'
    )
    expect(baseUrlCli('https://kenari.id/v1')).toBe('https://kenari.id')
    expect(baseUrlCli('  https://kenari.id/v1/  ')).toBe('https://kenari.id')
  })

  it('semua model diarahkan ke model pilihan user', () => {
    const env = envProviderCustom({ ...dasar, konteks: 200_000, envInduk: { PATH: 'C:\\bin' } })
    expect(env.ANTHROPIC_BASE_URL).toBe('https://g.test/anthropic')
    expect(env.ANTHROPIC_AUTH_TOKEN).toBe('k-1')
    expect(env.ANTHROPIC_API_KEY).toBe('k-1')
    expect(env.ANTHROPIC_MODEL).toBe('MiniMax-M3')
    for (const nama of [
      'ANTHROPIC_DEFAULT_OPUS_MODEL',
      'ANTHROPIC_DEFAULT_SONNET_MODEL',
      'ANTHROPIC_DEFAULT_HAIKU_MODEL',
      'ANTHROPIC_SMALL_FAST_MODEL'
    ]) {
      expect(env[nama]).toBe('MiniMax-M3')
    }
    expect(env.CLAUDE_CODE_MAX_CONTEXT_TOKENS).toBe('200000')
    expect(env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC).toBe('1')
    // Env lain milik Fungu tetap diwarisi (PATH dsb).
    expect(env.PATH).toBe('C:\\bin')
  })

  it('env terminal user tidak ikut: kredensial langganan tidak boleh bocor ke gateway (K-03)', () => {
    const env = envProviderCustom({
      ...dasar,
      envInduk: {
        ANTHROPIC_API_KEY: 'milik-langganan',
        ANTHROPIC_BASE_URL: 'https://gateway-lama',
        ANTHROPIC_CUSTOM_HEADERS: 'x: y',
        CLAUDE_CODE_OAUTH_TOKEN: 'oauth-langganan',
        CLAUDE_CODE_MAX_CONTEXT_TOKENS: '999',
        LAIN: 'tetap'
      }
    })
    expect(env.ANTHROPIC_API_KEY).toBe('k-1')
    expect(env.ANTHROPIC_BASE_URL).toBe('https://g.test/anthropic')
    expect(env.ANTHROPIC_CUSTOM_HEADERS).toBeUndefined()
    expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined()
    // Konteks tidak diisi = batas konteks milik user juga dibuang, bukan diwarisi.
    expect(env.CLAUDE_CODE_MAX_CONTEXT_TOKENS).toBeUndefined()
    expect(env.LAIN).toBe('tetap')
  })

  it('konteks kosong atau nol tidak memasang batas konteks', () => {
    expect(envProviderCustom({ ...dasar, envInduk: {} }).CLAUDE_CODE_MAX_CONTEXT_TOKENS).toBe(
      undefined
    )
    expect(
      envProviderCustom({ ...dasar, konteks: 0, envInduk: {} }).CLAUDE_CODE_MAX_CONTEXT_TOKENS
    ).toBeUndefined()
  })
})
