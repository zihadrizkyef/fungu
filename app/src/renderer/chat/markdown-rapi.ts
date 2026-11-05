/**
 * Perapian teks markdown sebelum dirender. Semua fungsi murni: tanpa React atau DOM.
 *
 * Dipakai karena agent hampir selalu menulis rumus blok dalam satu baris
 * (`$$E=mc^2$$`). `remark-math` membaca bentuk itu sebagai rumus **inline**,
 * jadi rumusnya ikut mengalir di tengah kalimat, bukan jadi blok di tengah.
 */

/** Satu baris yang isinya persis `$$…$$` (boleh berspasi di tepi). */
const SATU_BARIS_MATH_BLOK = /^\s*\$\$(.+?)\$\$\s*$/

/**
 * Ubah `$$…$$` satu baris menjadi bentuk tiga baris yang dibaca `remark-math`
 * sebagai rumus blok. Baris di dalam blok kode (pagar ``` atau ~~~) tidak disentuh,
 * begitu juga `$…$` inline biasa.
 */
export function rapikanMathBlok(teks: string): string {
  if (!teks.includes('$$')) return teks
  const hasil: string[] = []
  /** Karakter pagar blok kode yang sedang terbuka, mis. "```"; `null` = tidak di dalam kode. */
  let pagar: string | null = null

  for (const baris of teks.split('\n')) {
    const pagarBaris = /^\s*(`{3,}|~{3,})/.exec(baris)
    if (pagarBaris) {
      const tanda = pagarBaris[1]!
      if (pagar === null) pagar = tanda.slice(0, 1)
      else if (tanda.startsWith(pagar)) pagar = null
      hasil.push(baris)
      continue
    }
    if (pagar !== null) {
      hasil.push(baris)
      continue
    }

    const cocok = SATU_BARIS_MATH_BLOK.exec(baris)
    const isi = cocok?.[1]?.trim()
    if (isi === undefined || isi === '') {
      hasil.push(baris)
      continue
    }
    hasil.push('$$', isi, '$$')
  }
  return hasil.join('\n')
}
