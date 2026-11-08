import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pengenalanPesan } from '../../../src/main/agent/claude/tipe-sdk'

describe('tipe-sdk', () => {
  it('mengenali jenis yang sudah ada dan menandai yang belum', () => {
    expect(pengenalanPesan({ type: 'assistant' })).toBe('tampil')
    expect(pengenalanPesan({ type: 'system', subtype: 'init' })).toBe('dipakai')
    expect(pengenalanPesan({ type: 'system', subtype: 'hook_started' })).toBe('belum')
    expect(pengenalanPesan({ type: 'system', subtype: 'baru_sekali' })).toBe('belum')
    expect(pengenalanPesan({ type: 'jenis_baru' })).toBe('belum')
    expect(pengenalanPesan({})).toBe('belum')
  })

  it('kode aplikasi tidak mengimpor SDK saat runtime (K-59)', () => {
    const akar = join(__dirname, '../../../src')
    const periksa = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
        const p = join(dir, d.name)
        if (d.isDirectory()) return periksa(p)
        if (!/\.(ts|tsx)$/.test(d.name)) return []
        const isi = readFileSync(p, 'utf8')
        return /^import(?!\s+type)[^;\n]*claude-agent-sdk/m.test(isi) ||
          /require\(['"]@anthropic-ai\/claude-agent-sdk/.test(isi)
          ? [p]
          : []
      })
    expect(periksa(akar)).toEqual([])
  })
})
