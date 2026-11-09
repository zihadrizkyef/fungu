/**
 * Detail kartu tool (B17): ikon beraksen per tool, ringkasan 1 baris yang lebih hidup,
 * dan parameter yang tampil progresif saat agent masih menyusun panggilan (B19).
 * Semua fungsi murni — dipakai KartuTool di Gelembung.tsx.
 */
import type { Objek } from './pesan'

/** Kategori tool untuk kelas CSS aksen ikon (opsi A mockup). */
export type KategoriAlat = 'jalur' | 'eksekusi' | 'eksplorasi' | 'web' | 'task' | 'lain'

/** Kelompokkan nama tool (huruf kecil) ke kategori tampilan. Tool tak dikenal → 'lain'. */
export function kategoriAlat(nama: string): KategoriAlat {
  switch (nama.toLowerCase()) {
    case 'read':
    case 'edit':
    case 'write':
    case 'multiedit':
    case 'str_replace':
    case 'notebookedit':
      return 'jalur'
    case 'bash':
    case 'shell':
    case 'run':
      return 'eksekusi'
    case 'grep':
    case 'glob':
    case 'search':
      return 'eksplorasi'
    case 'websearch':
    case 'webfetch':
    case 'fetch':
      return 'web'
    case 'task':
    case 'agent':
      return 'task'
    default:
      return 'lain'
  }
}

/** Glyph ikon per kategori; tool tak dikenal memakai 🔧 generik. */
export function ikonAlat(nama: string): string {
  switch (kategoriAlat(nama)) {
    case 'jalur':
      return nama.toLowerCase() === 'read' ? '📖' : '✏'
    case 'eksekusi':
      return '$'
    case 'eksplorasi':
      return '🔍'
    case 'web':
      return '🌐'
    case 'task':
      return '🤖'
    default:
      return '🔧'
  }
}

/** Ringkasan perintah Bash satu baris: ganti baris jadi spasi, potong di batas. */
function potong(teks: string, batas = 80): string {
  const satu = teks.replace(/\s+/g, ' ').trim()
  return satu.length > batas ? `${satu.slice(0, batas - 1)}…` : satu
}

/** Nama berkas terakhir dari path (mendukung / dan \). */
function berkasPendek(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

/**
 * Ringkasan 1 baris per tool untuk kepala kartu. Tool dikenal mendapat ringkasan khusus;
 * tool tak dikenal cukup memakai labelnya. `null` berarti pakai ringkasan lama dari pesan.ts.
 */
export function ringkasKartu(nama: string, masukan: Objek): string | null {
  const kasus = nama.toLowerCase()
  switch (kasus) {
    case 'bash':
    case 'shell':
    case 'run': {
      const perintah = masukan.command ?? masukan.cmd
      return typeof perintah === 'string' && perintah !== '' ? potong(perintah) : null
    }
    case 'edit':
    case 'write':
    case 'multiedit':
    case 'str_replace':
    case 'notebookedit': {
      const path = berkas(masukan)
      if (path === null) return null
      const baris = jumlahBarisEdit(masukan)
      const tambah = baris === null ? '' : ` · ${baris}`
      return `${berkasPendek(path)}${tambah}`
    }
    case 'read': {
      const path = berkas(masukan)
      return path === null ? null : berkasPendek(path)
    }
    case 'grep': {
      const pola = typeof masukan.pattern === 'string' ? masukan.pattern : ''
      return pola === '' ? null : potong(`"${pola}"`, 48)
    }
    case 'glob': {
      const pola = typeof masukan.pattern === 'string' ? masukan.pattern : ''
      return pola === '' ? null : potong(pola, 48)
    }
    case 'websearch': {
      const kueri = typeof masukan.query === 'string' ? masukan.query : ''
      return kueri === '' ? null : potong(`"${kueri}"`, 60)
    }
    case 'webfetch':
    case 'fetch': {
      const url = typeof masukan.url === 'string' ? masukan.url : ''
      return url === '' ? null : potong(url, 60)
    }
    case 'task':
    case 'agent': {
      const isi = masukan.description ?? masukan.prompt ?? masukan.deskripsi
      return typeof isi === 'string' && isi !== '' ? potong(isi, 60) : null
    }
    default:
      return null
  }
}

function berkas(masukan: Objek): string | null {
  for (const kunci of ['file_path', 'path', 'notebook_path', 'filePath']) {
    const nilai = masukan[kunci]
    if (typeof nilai === 'string' && nilai !== '') return nilai
  }
  return null
}

/**
 * Perkiraan perubahan baris untuk Edit/Write: hitung baris `+`/`−` dari old/new string
 * (untuk Write = seluruh isi baru). `null` kalau tidak bisa dihitung.
 */
export function jumlahBarisEdit(masukan: Objek): string | null {
  const edits = Array.isArray(masukan.edits)
    ? masukan.edits.filter((e): e is Objek => typeof e === 'object' && e !== null)
    : [masukan]
  let tambah = 0
  let buang = 0
  let ada = false
  for (const u of edits) {
    const lama = typeof u.old_string === 'string' ? u.old_string : null
    const baru = typeof u.new_string === 'string' ? u.new_string : null
    if (lama === null && baru === null) continue
    ada = true
    buang += lama === null ? 0 : lama.split('\n').length
    tambah += baru === null ? 0 : baru.split('\n').length
  }
  if (!ada) return null
  return `+${tambah} −${buang}`
}

/**
 * Baca masukan tool dari teks yang MUNGKIN masih setengah jadi (B19). JSON yang belum lengkap
 * menghasilkan objek dengan kunci yang sudah ada; yang sama sekali tidak bisa diurai → `null`.
 */
export function bacaMasukan(teks: string): Objek | null {
  if (teks.trim() === '') return null
  try {
    const nilai: unknown = JSON.parse(teks)
    return typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai)
      ? (nilai as Objek)
      : null
  } catch {
    return null
  }
}

/**
 * Parameter tampil progresif di kartu (B19): tiap kunci yang sudah lengkap jadi satu baris
 * `kunci: nilai`, sisanya pesan "masih menyusun". Dipakai untuk kartu yang masih bertumbuh.
 */
export function paramBertahap(teks: string): { kunci: string; nilai: string }[] | null {
  const masukan = bacaMasukan(teks)
  if (masukan === null || Object.keys(masukan).length === 0) return null
  return Object.entries(masukan).map(([kunci, nilai]) => ({
    kunci,
    nilai: typeof nilai === 'string' ? nilai : JSON.stringify(nilai)
  }))
}

/**
 * Jumlah hasil pencarian dari keluaran Grep/Glob (baris pertama CLI berisi "Found N files").
 * `null` kalau tidak terbaca.
 */
export function jumlahHasilCari(keluaran: string | null): number | null {
  if (keluaran === null) return null
  const cocok = /Found (\d+)/i.exec(keluaran)
  if (cocok) return Number(cocok[1])
  // Glob sering langsung mengembalikan daftar path, satu per baris.
  const baris = keluaran
    .trim()
    .split('\n')
    .filter((b) => b.trim() !== '')
  return baris.length > 0 ? baris.length : null
}
