/**
 * Perapian teks markdown sebelum dirender. Semua fungsi murni: tanpa React atau DOM.
 *
 * Dua pemakai:
 * - `rapikanMathBlok` selalu dipakai, karena agent hampir selalu menulis rumus blok
 *   dalam satu baris (`$$E=mc^2$$`). `remark-math` membaca bentuk itu sebagai rumus
 *   **inline**, jadi rumusnya ikut mengalir di tengah kalimat, bukan jadi blok di tengah.
 * - `rapikanSetengahJadi` hanya dipakai selama balon masih bertumbuh (streaming),
 *   supaya tanda markdown yang belum selesai tidak tampil mentah di layar.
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

/* ------------------------------------------------------------------------- *
 * Perapian balon yang masih bertumbuh (T-079)
 * ------------------------------------------------------------------------- */

/** Baris pagar blok kode (``` atau ~~~), boleh menjorok tiga spasi. */
const PAGAR = /^\s{0,3}(`{3,}|~{3,})/

/** Kode sebaris; isinya dibuang saat menghitung penekanan. */
const KODE_SEBARIS = /`[^`\n]*`/g

/** Sel pemisah tabel: `---`, `:---`, `---:`, `:---:`. */
const SEL_PEMISAH = /^\s*:?-+:?\s*$/

/** Pecah satu baris tabel jadi selnya; `\|` yang di-escape tidak memisah. */
function selTabel(baris: string): string[] {
  const t = baris.trim()
  const mulai = t.startsWith('|') ? 1 : 0
  let akhir = t.length
  // Buang satu pipa penutup, tapi bukan `\|`.
  if (akhir > mulai && t[akhir - 1] === '|' && t[akhir - 2] !== '\\') akhir -= 1
  const sel: string[] = []
  let kini = ''
  for (let i = mulai; i < akhir; i++) {
    const c = t[i]!
    if (c === '\\' && t[i + 1] === '|') {
      kini += '|'
      i++
      continue
    }
    if (c === '|') {
      sel.push(kini)
      kini = ''
      continue
    }
    kini += c
  }
  sel.push(kini)
  return sel
}

/** Apakah baris ini baris pemisah tabel GFM, mis. `| --- | :---: |`. */
function adalahPemisah(baris: string): boolean {
  if (!baris.includes('|')) return false
  const sel = selTabel(baris)
  return sel.length > 0 && sel.every((s) => SEL_PEMISAH.test(s))
}

/**
 * Lengkapi satu tabel GFM: sisipkan baris pemisah kalau belum ikut terkirim, dan
 * genapkan jumlah sel baris terakhir yang masih setengah jadi.
 * `terakhir` = tabel ini blok penutup teks (biasanya begitu saat streaming).
 */
function rapikanTabel(baris: string[], terakhir: boolean): string[] {
  const kolom = selTabel(baris[0]!).length
  const hasil = [...baris]
  if (!adalahPemisah(hasil[1] ?? '')) {
    const pemisah = Array<string>(kolom).fill('---').join(' | ')
    hasil.splice(1, 0, `| ${pemisah} |`)
  }
  if (terakhir) {
    const i = hasil.length - 1
    const kini = hasil[i]!
    const sel = selTabel(kini)
    if (!adalahPemisah(kini) && sel.length < kolom) {
      let dasar = kini.trimEnd()
      if (dasar.endsWith('|') && !dasar.endsWith('\\|')) dasar = dasar.slice(0, -1).trimEnd()
      hasil[i] = `${dasar}${' |'.repeat(kolom - sel.length)} |`
    }
  }
  return hasil
}

/**
 * Rapikan markdown yang **belum selesai** saat balon masih bertumbuh:
 * - pagar blok kode yang belum ditutup ditutup di akhir;
 * - `**` dan `~~` yang jumlahnya ganjil ditutup;
 * - tabel GFM tanpa baris pemisah `| --- |` dilengkapi, baris terakhir yang belum
 *   penuh digenapkan jumlah selnya.
 *
 * Aturan penting:
 * - Hanya untuk balon yang masih hidup. Pesan utuh tidak boleh dirapikan, supaya
 *   riwayat yang sudah tersimpan tidak berubah saat digambar ulang.
 * - Idempoten: dipanggil dua kali hasilnya sama, jadi aman dijalankan tiap render.
 * - Isi blok kode tidak pernah disentuh.
 * - Penekanan tunggal `*` dan `_` sengaja dilewati: terlalu sering bentrok dengan
 *   butir daftar dan nama variabel (`snake_case`).
 * - Satu lintasan baris, tanpa pola bersarang; aman dipanggil puluhan kali per detik.
 */
export function rapikanSetengahJadi(teks: string): string {
  // Jalur cepat: tidak ada penanda yang perlu dirapikan.
  if (
    !teks.includes('```') &&
    !teks.includes('~~~') &&
    !teks.includes('**') &&
    !teks.includes('~~') &&
    !teks.includes('|')
  ) {
    return teks
  }

  const masukan = teks.split('\n')
  const hasil: string[] = []
  /** Pagar blok kode yang sedang terbuka, mis. "```"; `null` = di luar kode. */
  let pagar: string | null = null
  /** Sedang di dalam rumus blok `$$…$$` (hasil `rapikanMathBlok`). */
  let dalamMath = false
  /** Jumlah penekanan yang belum berpasangan, dihitung di luar kode dan rumus. */
  let bintang = 0
  let coret = 0
  /** Baris tempat `**` / `~~` yang masih terbuka dimulai: di situ penutupnya ditempel. */
  let indeksBintang: number | null = null
  let indeksCoret: number | null = null

  const hitungPenekanan = (baris: string, indeks: number): void => {
    const tanpaKode = baris.replace(KODE_SEBARIS, '')
    const nBintang = (tanpaKode.match(/\*\*/g) ?? []).length
    for (let k = 0; k < nBintang; k++) {
      bintang++
      if (bintang % 2 === 1) indeksBintang = indeks
    }
    const nCoret = (tanpaKode.match(/~~/g) ?? []).length
    for (let k = 0; k < nCoret; k++) {
      coret++
      if (coret % 2 === 1) indeksCoret = indeks
    }
  }

  for (let i = 0; i < masukan.length; i++) {
    const baris = masukan[i]!
    const bukaPagar = PAGAR.exec(baris)

    if (pagar !== null) {
      const tutup =
        bukaPagar !== null && bukaPagar[1]![0] === pagar[0] && bukaPagar[1]!.length >= pagar.length
      if (tutup) pagar = null
      hasil.push(baris)
      continue
    }
    if (bukaPagar !== null) {
      pagar = bukaPagar[1]!
      hasil.push(baris)
      continue
    }

    // Baris pembatas rumus blok: jangan dijadikan tempat menempel penutup penekanan,
    // nanti `$$**` merusak pembatasnya.
    if (baris.trim() === '$$') {
      dalamMath = !dalamMath
      hasil.push(baris)
      continue
    }
    if (dalamMath) {
      hasil.push(baris)
      continue
    }

    if (baris.trimStart().startsWith('|')) {
      // Satu tabel = baris berurutan yang dimulai pipa.
      const mulai = i
      while (i + 1 < masukan.length && masukan[i + 1]!.trimStart().startsWith('|')) i++
      const tabel = rapikanTabel(masukan.slice(mulai, i + 1), i === masukan.length - 1)
      for (let k = 0; k < tabel.length; k++) hitungPenekanan(tabel[k]!, hasil.length + k)
      hasil.push(...tabel)
      continue
    }

    hitungPenekanan(baris, hasil.length)
    hasil.push(baris)
  }

  // Penutup ditempel di baris tempat penanda itu dibuka, bukan di ujung teks: kalau
  // ditempel di ujung, `**` bisa masuk ke dalam blok kode atau menempel di `$$`.
  if (bintang % 2 === 1 && indeksBintang !== null) {
    const baris = hasil[indeksBintang]!
    // Karakter tunggal yang telanjur masuk (mis. `**tebal*`) cukup digenapkan.
    const tunggal = baris.endsWith('*') && !baris.endsWith('**')
    hasil[indeksBintang] = baris + (tunggal ? '*' : '**')
  }
  if (coret % 2 === 1 && indeksCoret !== null) {
    const baris = hasil[indeksCoret]!
    const tunggal = baris.endsWith('~') && !baris.endsWith('~~')
    hasil[indeksCoret] = baris + (tunggal ? '~' : '~~')
  }

  let keluaran = hasil.join('\n')
  if (pagar !== null) {
    keluaran += keluaran.endsWith('\n') ? pagar : `\n${pagar}`
  }
  return keluaran
}
