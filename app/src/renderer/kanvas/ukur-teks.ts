/// <reference lib="dom" />
/**
 * Pengukur lebar teks nyata (kanvas 2D, font dan ukuran yang sama dengan judul kartu), supaya
 * perkiraan jumlah baris nama di `tata-letak.ts` cocok dengan hasil gambar (T-092).
 * Di luar browser (test) tidak ada: tata letak memakai perkiraan per huruf.
 */
let konteks: CanvasRenderingContext2D | null | undefined

/** Lebar teks (px) judul kartu: tebal 14 px, font yang dipakai aplikasi. */
export function lebarJudul(teks: string): number | null {
  if (konteks === undefined) {
    try {
      konteks =
        typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
      if (konteks) {
        const fam = getComputedStyle(document.body).fontFamily || 'sans-serif'
        konteks.font = `700 14px ${fam}`
      }
    } catch {
      konteks = null
    }
  }
  return konteks ? konteks.measureText(teks).width : null
}

/** Banyak baris `teks` di lebar `ruang` px: pindah baris di spasi, kata terlalu panjang dipotong. */
export function hitungBaris(teks: string, ruang: number, ukur: (t: string) => number): number {
  let baris = 1
  let lebar = 0
  const spasi = ukur(' ')
  for (const kata of teks.split(/\s+/).filter(Boolean)) {
    let w = ukur(kata)
    // Kata lebih lebar dari satu baris: terpotong di mana saja (overflow-wrap: anywhere).
    while (w > ruang) {
      if (lebar > 0) {
        baris++
        lebar = 0
      }
      w -= ruang
      if (w > 0) baris++
    }
    const butuh = lebar === 0 ? w : lebar + spasi + w
    if (butuh > ruang && lebar > 0) {
      baris++
      lebar = w
    } else lebar = butuh
  }
  return baris
}
