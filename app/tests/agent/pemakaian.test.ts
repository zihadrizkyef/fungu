/** Uji pengurai pemakaian dan kuota (T-051). Murni, memakai bentuk event asli tiap provider. */
import { describe, expect, it } from 'vitest'
import {
  kuotaDariEvent,
  pemakaianClaude,
  pemakaianCommandcode,
  pemakaianOpencode
} from '../../src/main/agent/pemakaian'

/** Bentuk `result` Claude hasil uji nyata dua giliran di satu proses (total kumulatif, usage per giliran). */
const giliran1 = {
  type: 'result',
  total_cost_usd: 0.0096308,
  usage: {
    input_tokens: 2,
    cache_creation_input_tokens: 48143,
    cache_read_input_tokens: 0,
    output_tokens: 4
  }
}
const giliran2 = {
  type: 'result',
  total_cost_usd: 0.0140283,
  usage: {
    input_tokens: 2,
    cache_creation_input_tokens: 20282,
    cache_read_input_tokens: 33840,
    output_tokens: 5
  }
}

describe('pemakaianClaude', () => {
  it('giliran pertama memakai total apa adanya dan menjumlah semua jenis token', () => {
    const p = pemakaianClaude(giliran1, 0)
    expect(p?.biaya).toBeCloseTo(0.0096308, 8)
    expect(p?.token).toBe(2 + 48143 + 0 + 4)
    expect(p?.kumulatif).toBeCloseTo(0.0096308, 8)
  })

  it('giliran berikutnya di proses yang sama memakai selisih total', () => {
    const p = pemakaianClaude(giliran2, 0.0096308)
    expect(p?.biaya).toBeCloseTo(0.0043975, 7)
    expect(p?.token).toBe(2 + 20282 + 33840 + 5)
    expect(p?.kumulatif).toBeCloseTo(0.0140283, 7)
  })

  it('proses baru (resume) mulai dari nol: total lebih kecil dari sebelumnya dipakai utuh', () => {
    const p = pemakaianClaude({ ...giliran1, total_cost_usd: 0.003 }, 0.0140283)
    expect(p?.biaya).toBeCloseTo(0.003, 8)
  })

  it('mengabaikan event selain result dan result tanpa biaya maupun token', () => {
    expect(pemakaianClaude({ type: 'assistant' }, 0)).toBeNull()
    expect(pemakaianClaude({ type: 'result' }, 0)).toBeNull()
  })

  it('tidak percaya angka yang bukan angka', () => {
    expect(
      pemakaianClaude({ type: 'result', total_cost_usd: 'x', usage: { input_tokens: -5 } }, 0)
    ).toBeNull()
  })
})

describe('pemakaianOpencode', () => {
  it('menjumlah cost dan semua token satu langkah, termasuk cache', () => {
    const p = pemakaianOpencode({
      type: 'step_finish',
      part: {
        cost: 0.02,
        tokens: { input: 100, output: 50, reasoning: 10, cache: { read: 5, write: 3 } }
      }
    })
    expect(p).toEqual({ biaya: 0.02, token: 168 })
  })

  it('langkah tanpa cost dan tanpa token tidak dicatat', () => {
    expect(pemakaianOpencode({ type: 'step_finish', part: { cost: 0, tokens: {} } })).toBeNull()
    expect(pemakaianOpencode({ type: 'text', part: {} })).toBeNull()
  })
})

describe('pemakaianCommandcode', () => {
  it('menjumlah token dari usage dan tidak punya biaya', () => {
    const p = pemakaianCommandcode({
      type: 'result',
      usage: { inputTokens: 10, outputTokens: 4, cacheReadTokens: 2, cacheWriteTokens: 1 }
    })
    expect(p).toEqual({ biaya: 0, token: 17 })
  })

  it('result tanpa usage tidak dicatat', () => {
    expect(pemakaianCommandcode({ type: 'result', finalText: 'x' })).toBeNull()
  })
})

describe('kuotaDariEvent', () => {
  /** Bentuk `rate_limit_event` asli dari uji nyata. */
  const asli = {
    type: 'rate_limit_event',
    rate_limit_info: {
      status: 'allowed',
      resetsAt: 1793859600,
      rateLimitType: 'five_hour',
      unifiedWindows: {
        five_hour: { utilization: 0.16, resetsAt: 1793859600, status: 'allowed' },
        seven_day: { utilization: 0.74, resetsAt: 1793894400, status: 'allowed' }
      }
    }
  }

  it('mengubah utilization 0–1 jadi persen dan resetsAt (detik) jadi ISO', () => {
    const k = kuotaDariEvent(asli, '2026-11-05T08:00:00Z')
    expect(k?.limaJam?.persen).toBe(16)
    expect(k?.tujuhHari?.persen).toBe(74)
    expect(k?.limaJam?.reset).toBe(new Date(1793859600 * 1000).toISOString())
    expect(k?.status).toBe('allowed')
    expect(k?.diperbarui).toBe('2026-11-05T08:00:00Z')
  })

  it('membatasi persen di 0–100', () => {
    const k = kuotaDariEvent(
      { rate_limit_info: { unifiedWindows: { five_hour: { utilization: 1.4 } } } },
      'x'
    )
    expect(k?.limaJam?.persen).toBe(100)
    expect(k?.limaJam?.reset).toBeNull()
  })

  it('null bila tidak ada jendela yang dikenali (fixture lama hanya berisi status)', () => {
    expect(kuotaDariEvent({ rate_limit_info: { status: 'allowed' } }, 'x')).toBeNull()
    expect(kuotaDariEvent({ type: 'rate_limit_event' }, 'x')).toBeNull()
  })

  it('status rejected dibawa apa adanya (kuota habis)', () => {
    const k = kuotaDariEvent(
      {
        rate_limit_info: {
          status: 'rejected',
          unifiedWindows: { five_hour: { utilization: 1 } }
        }
      },
      'x'
    )
    expect(k?.status).toBe('rejected')
  })
})
