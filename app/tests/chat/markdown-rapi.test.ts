/** Uji perapian teks markdown sebelum dirender (T-078). */
import { describe, expect, it } from 'vitest'
import { rapikanMathBlok } from '../../src/renderer/chat/markdown-rapi'

describe('rapikanMathBlok', () => {
  it('rumus satu baris dipecah jadi bentuk rumus blok', () => {
    expect(rapikanMathBlok('$$E=mc^2$$')).toBe('$$\nE=mc^2\n$$')
    expect(rapikanMathBlok('  $$\\frac{a}{b}$$  ')).toBe('$$\n\\frac{a}{b}\n$$')
  })

  it('mengubah tiap baris rumus, teks lain dibiarkan', () => {
    const masuk = 'Sebelum\n\n$$a+b$$\n\nSesudah\n\n$$c$$\n'
    expect(rapikanMathBlok(masuk)).toBe('Sebelum\n\n$$\na+b\n$$\n\nSesudah\n\n$$\nc\n$$\n')
  })

  it('rumus inline $…$ dan rumus blok yang sudah benar tidak disentuh', () => {
    const inline = 'Nilai $x^2$ tetap inline.'
    expect(rapikanMathBlok(inline)).toBe(inline)
    const blok = '$$\nx^2\n$$'
    expect(rapikanMathBlok(blok)).toBe(blok)
  })

  it('baris di dalam blok kode tidak diubah', () => {
    const masuk = ['```ts', 'const a = "$$bukan rumus$$"', '```', '', '$$x$$'].join('\n')
    expect(rapikanMathBlok(masuk)).toBe(
      ['```ts', 'const a = "$$bukan rumus$$"', '```', '', '$$\nx\n$$'].join('\n')
    )
  })

  it('pagar kode bertanda ~ juga dikenali', () => {
    const masuk = ['~~~', '$$tetap$$', '~~~', '$$y$$'].join('\n')
    expect(rapikanMathBlok(masuk)).toBe(['~~~', '$$tetap$$', '~~~', '$$\ny\n$$'].join('\n'))
  })

  it('tanpa $$ langsung dikembalikan apa adanya', () => {
    const teks = '# Judul\n\nteks biasa'
    expect(rapikanMathBlok(teks)).toBe(teks)
  })

  it('$$ kosong tidak dianggap rumus', () => {
    expect(rapikanMathBlok('$$$$')).toBe('$$$$')
    expect(rapikanMathBlok('$$   $$')).toBe('$$   $$')
  })
})
