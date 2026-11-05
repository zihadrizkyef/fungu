/**
 * Tabel di jawaban AI: baca isinya dari AST `react-markdown`, lalu tulis ulang
 * sebagai Markdown GFM atau CSV. Semua fungsi murni: tanpa React, DOM, atau ReactNode.
 *
 * Pemakainya `Markdown.tsx` (`Tabel`): komponen pengganti `table` menerima simpul
 * `hast` hasil parse (`node`), jadi isi sel diambil dari AST yang sudah ada —
 * bukan hasil mem-parse ulang teks markdown.
 */
import type { Element, ElementContent } from 'hast'

/** Isi satu tabel: baris kepala + baris data, semua sudah berupa teks polos. */
export interface IsiTabel {
  kepala: string[]
  baris: string[][]
}

/** Anak-anak yang berupa elemen (teks dan komentar dibuang). */
function anakElemen(children: readonly ElementContent[]): Element[] {
  return children.filter((n): n is Element => n.type === 'element')
}

/**
 * Teks polos satu sel: teks, kode sebaris, tebal/miring, dan tautan ikut jadi teks.
 * `<br>` dihitung sebagai spasi (sel tabel tidak boleh punya baris baru).
 */
function teksSel(children: readonly ElementContent[]): string {
  let hasil = ''
  for (const n of children) {
    if (n.type === 'text') hasil += n.value
    else if (n.type === 'element') hasil += n.tagName === 'br' ? ' ' : teksSel(n.children)
  }
  return hasil
}

/** Rapatkan spasi dan buang baris baru, supaya satu sel muat di satu baris Markdown/CSV. */
function rapat(teks: string): string {
  return teks.replace(/\s+/g, ' ').trim()
}

/** Isi satu `<tr>`: teks tiap `<th>`/`<td>` berurutan. */
function selBaris(tr: Element): string[] {
  return anakElemen(tr.children)
    .filter((c) => c.tagName === 'th' || c.tagName === 'td')
    .map((c) => rapat(teksSel(c.children)))
}

/** Baris `<tr>` milik tabel: dari `thead`/`tbody`, atau langsung dari tabelnya. */
function barisTabel(node: Element): Element[] {
  const hasil: Element[] = []
  for (const n of anakElemen(node.children)) {
    if (n.tagName === 'thead' || n.tagName === 'tbody') {
      for (const tr of anakElemen(n.children)) if (tr.tagName === 'tr') hasil.push(tr)
    } else if (n.tagName === 'tr') {
      hasil.push(n)
    }
  }
  return hasil
}

/**
 * Baca satu simpul `table` (hast) jadi baris kepala + baris data.
 * Baris pertama selalu dianggap kepala — begitulah cara GFM membacanya.
 */
export function bacaTabel(node: Element): IsiTabel {
  const semua = barisTabel(node)
    .map(selBaris)
    .filter((r) => r.length > 0)
  const kepala = semua[0]
  if (kepala === undefined) return { kepala: [], baris: [] }
  return {
    kepala,
    baris: semua.slice(1).map((r) => ratakan(r, kepala.length))
  }
}

/** Samakan jumlah sel satu baris dengan jumlah kolom. */
function ratakan(baris: readonly string[], kolom: number): string[] {
  return Array.from({ length: kolom }, (_, i) => baris[i] ?? '')
}

/** Satu sel Markdown: pipa di dalam teks harus di-escape, kalau tidak tabelnya pecah. */
function selMarkdown(teks: string): string {
  return teks.replace(/\|/g, '\\|')
}

/** Baris tabel GFM, mis. `| a | b |`. */
function barisMarkdown(sel: readonly string[]): string {
  return `| ${sel.map(selMarkdown).join(' | ')} |`
}

/**
 * Tabel utuh sebagai Markdown GFM: baris kepala, baris pemisah `| --- |`,
 * lalu semua baris data. Hasilnya bisa ditempel ke chat lain atau dokumen.
 */
export function markdownDariTabel(tabel: IsiTabel): string {
  const kolom = tabel.kepala.length
  if (kolom === 0) return ''
  const pemisah = `| ${Array<string>(kolom).fill('---').join(' | ')} |`
  return [
    barisMarkdown(tabel.kepala),
    pemisah,
    ...tabel.baris.map((r) => barisMarkdown(ratakan(r, kolom)))
  ].join('\n')
}

/** Satu sel CSV: selalu dibungkus tanda kutip, `"` di dalamnya jadi `""` (RFC 4180). */
function selCsv(teks: string): string {
  return `"${teks.replace(/"/g, '""')}"`
}

/**
 * Tabel sebagai CSV (RFC 4180 sederhana): semua sel dibungkus tanda kutip ganda,
 * pemisah koma, akhir baris CRLF, ditutup satu CRLF di baris terakhir.
 */
export function csvDariTabel(tabel: IsiTabel): string {
  const kolom = tabel.kepala.length
  if (kolom === 0) return ''
  const baris = [tabel.kepala, ...tabel.baris].map((r) => ratakan(r, kolom).map(selCsv).join(','))
  return `${baris.join('\r\n')}\r\n`
}

/** Nama berkas unduhan, mis. `fungu-tabel-20261105-1432.csv` (waktu lokal). */
export function namaBerkasCsv(saat: Date): string {
  const dua = (n: number): string => String(n).padStart(2, '0')
  const tanggal = `${saat.getFullYear()}${dua(saat.getMonth() + 1)}${dua(saat.getDate())}`
  const jam = `${dua(saat.getHours())}${dua(saat.getMinutes())}`
  return `fungu-tabel-${tanggal}-${jam}.csv`
}
