/** Uji perapian teks markdown sebelum dirender (T-078, T-079). */
import { describe, expect, it } from 'vitest'
import { rapikanMathBlok, rapikanSetengahJadi } from '../../src/renderer/chat/markdown-rapi'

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

describe('rapikanSetengahJadi', () => {
  it('pagar kode yang belum ditutup ditutup di akhir', () => {
    const masuk = 'Contoh:\n```ts\nconst a = 1'
    expect(rapikanSetengahJadi(masuk)).toBe('Contoh:\n```ts\nconst a = 1\n```')
    expect(rapikanSetengahJadi('~~~\nsedang nulis')).toBe('~~~\nsedang nulis\n~~~')
  })

  it('tebal yang jumlahnya ganjil ditutup, termasuk yang baru setengah diketik', () => {
    expect(rapikanSetengahJadi('Halo **dunia')).toBe('Halo **dunia**')
    expect(rapikanSetengahJadi('Halo **dunia*')).toBe('Halo **dunia**')
    expect(rapikanSetengahJadi('**sudah rapi** lalu teks')).toBe('**sudah rapi** lalu teks')
  })

  it('coret yang jumlahnya ganjil ditutup', () => {
    expect(rapikanSetengahJadi('Ini ~~coret')).toBe('Ini ~~coret~~')
    expect(rapikanSetengahJadi('~~a~~ dan ~~b')).toBe('~~a~~ dan ~~b~~')
  })

  it('tabel tanpa baris pemisah dilengkapi', () => {
    const masuk = '| Nama | Nilai |\n| Satu | 1 |'
    expect(rapikanSetengahJadi(masuk)).toBe('| Nama | Nilai |\n| --- | --- |\n| Satu | 1 |')
    expect(rapikanSetengahJadi('| Nama | Nilai |')).toBe('| Nama | Nilai |\n| --- | --- |')
  })

  it('baris terakhir tabel yang masih setengah digenapkan jumlah selnya', () => {
    const masuk = '| A | B | C |\n| --- | --- | --- |\n| 1 | 2'
    expect(rapikanSetengahJadi(masuk)).toBe('| A | B | C |\n| --- | --- | --- |\n| 1 | 2 | |')
    // Baris tengah yang pendek dibiarkan: GFM sudah menggenapkannya sendiri.
    const tengah = '| A | B |\n| --- | --- |\n| 1 |\n| 2 | dua |'
    expect(rapikanSetengahJadi(tengah)).toBe(tengah)
  })

  it('isi blok kode tidak disentuh', () => {
    const masuk = '```js\nconst a = "**belum"\nconst b = "| x |"\nconst c = 1'
    expect(rapikanSetengahJadi(masuk)).toBe(
      '```js\nconst a = "**belum"\nconst b = "| x |"\nconst c = 1\n```'
    )
    const utuh = '```js\nconst a = "**belum"\n```'
    expect(rapikanSetengahJadi(utuh)).toBe(utuh)
  })

  it('penutup penekanan tidak jatuh ke dalam blok kode', () => {
    const masuk = '**judul\n```\nkode\n```'
    expect(rapikanSetengahJadi(masuk)).toBe('**judul**\n```\nkode\n```')
  })

  it('penutup penekanan tidak jatuh ke baris pembatas rumus blok', () => {
    // Urutan pemakaian di `IsiMarkdown`: math dulu, lalu perapian.
    const masuk = rapikanMathBlok('**Rumus\n$$a+b$$')
    expect(rapikanSetengahJadi(masuk)).toBe('**Rumus**\n$$\na+b\n$$')
  })

  it('penutup penekanan menempel di baris tempat penandanya dibuka', () => {
    const masuk = 'Ini **penting\n\n| A | B |\n| 1 |'
    expect(rapikanSetengahJadi(masuk)).toBe('Ini **penting**\n\n| A | B |\n| --- | --- |\n| 1 | |')
  })

  it('idempoten: dijalankan dua kali hasilnya sama', () => {
    const contoh = [
      'Contoh:\n```ts\nconst a = 1',
      'Halo **dunia*',
      'Ini ~~coret',
      '| A | B | C |\n| 1 | 2',
      '**judul\n```\nkode\n```',
      '# Judul\n\n**tebal** dan ~~coret~~'
    ]
    for (const masuk of contoh) {
      const sekali = rapikanSetengahJadi(masuk)
      expect(rapikanSetengahJadi(sekali)).toBe(sekali)
    }
  })

  it('teks yang sudah utuh tidak berubah', () => {
    const utuh = [
      '# Judul',
      '',
      '**tebal** dan ~~coret~~ serta `**bukan tebal**`.',
      '',
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      '```ts',
      'const a = 1',
      '```'
    ].join('\n')
    expect(rapikanSetengahJadi(utuh)).toBe(utuh)
    const polos = 'Teks biasa tanpa penanda apa pun.'
    expect(rapikanSetengahJadi(polos)).toBe(polos)
  })

  it('pipa dalam kode sebaris tidak dianggap tabel', () => {
    const masuk = 'Pakai `a | b` untuk memisah.'
    expect(rapikanSetengahJadi(masuk)).toBe(masuk)
  })
})
