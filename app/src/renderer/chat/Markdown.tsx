import { createContext, isValidElement, useContext, useEffect, useRef, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import type { Element } from 'hast'
import type { Components } from 'react-markdown'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { bacaTautanBerkas } from '@shared/berkas'
import type { InfoBerkasChat } from './berkas-chat'
import { TautanBerkas } from './TautanBerkas'
import { rapikanMathBlok, rapikanSetengahJadi } from './markdown-rapi'
import { bacaTabel, csvDariTabel, markdownDariTabel, namaBerkasCsv } from './tabel-rapi'

/** Chat pemilik jawaban (id + folder kerja) untuk tautan berkas di balon ini. */
const KonteksBerkas = createContext<InfoBerkasChat | undefined>(undefined)
/** `true` saat komponen `code` dirender di dalam blok kode (bukan kode sebaris). */
const KonteksBlokKode = createContext(false)

/** Teks polos dari anak React (kode sebaris biasanya cuma satu string). */
function teksPolos(anak: ReactNode): string {
  if (typeof anak === 'string' || typeof anak === 'number') return String(anak)
  if (Array.isArray(anak)) return anak.map(teksPolos).join('')
  if (isValidElement<{ children?: ReactNode }>(anak)) return teksPolos(anak.props.children)
  return ''
}

/** Bahasa dari anak `<code className="language-ts hljs">` di dalam blok kode. */
function bahasaDari(anak: ReactNode): string | null {
  if (!isValidElement<{ className?: string }>(anak)) return null
  const kelas = anak.props.className ?? ''
  const cocok = /language-([\w+-]+)/.exec(kelas)
  return cocok ? cocok[1]! : null
}

/**
 * Salin teks ke clipboard; `navigator.clipboard` bisa tak tersedia di halaman `file://`,
 * jadi ada cadangan `execCommand`. Tidak pernah melempar: gagal salin cukup `false`,
 * supaya UI tidak menampilkan error hanya karena clipboard diblokir.
 */
async function salinTeks(teks: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(teks)
    return true
  } catch {
    // Lanjut ke cara lama di bawah.
  }
  try {
    const kotak = document.createElement('textarea')
    kotak.value = teks
    kotak.style.position = 'fixed'
    kotak.style.opacity = '0'
    document.body.append(kotak)
    kotak.select()
    const berhasil = document.execCommand('copy')
    kotak.remove()
    return berhasil
  } catch {
    return false
  }
}

/** Tombol kecil dengan tanda "Tersalin" singkat. Dipakai kepala blok kode dan kepala tabel. */
function TombolSalin({
  ambilTeks,
  judul = 'Salin'
}: {
  ambilTeks: () => string
  judul?: string
}): JSX.Element {
  const [tersalin, setTersalin] = useState(false)

  const salin = (): void => {
    void salinTeks(ambilTeks()).then((berhasil) => {
      if (!berhasil) return
      setTersalin(true)
      window.setTimeout(() => setTersalin(false), 1400)
    })
  }

  return (
    <button type="button" className="chat-md-tombol" title={judul} onClick={salin}>
      {tersalin ? '✓ Tersalin' : 'Salin'}
    </button>
  )
}

/**
 * Blok kode: label bahasa, tombol bungkus baris, dan tombol salin.
 * Pewarnaan sintaksnya dari `rehype-highlight` (kelas `hljs-*`), warnanya di `chat.css`.
 */
function BlokKode({ children }: { children?: ReactNode }): JSX.Element {
  const pre = useRef<HTMLPreElement | null>(null)
  const [dibungkus, setDibungkus] = useState(false)
  const bahasa = bahasaDari(children)

  return (
    <div className={`chat-md-blok${dibungkus ? ' dibungkus' : ''}`}>
      <div className="chat-md-blok-atas">
        {bahasa !== null && <span className="chat-md-blok-bahasa">{bahasa}</span>}
        <button
          type="button"
          className="chat-md-tombol"
          title={dibungkus ? 'Jangan bungkus baris' : 'Bungkus baris panjang'}
          onClick={() => setDibungkus((b) => !b)}
        >
          {dibungkus ? '↩' : '⤶'}
        </button>
        <TombolSalin ambilTeks={() => pre.current?.textContent ?? ''} />
      </div>
      <pre ref={pre}>
        <KonteksBlokKode.Provider value={true}>{children}</KonteksBlokKode.Provider>
      </pre>
    </div>
  )
}

/** Unduh CSV lewat Blob + anchor `download`; tidak perlu kanal main baru. */
function unduhCsv(isi: string, nama: string): void {
  try {
    const blob = new Blob([isi], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const tautan = document.createElement('a')
    tautan.href = url
    tautan.download = nama
    document.body.append(tautan)
    tautan.click()
    tautan.remove()
    // Objek URL baru boleh dibuang setelah unduhan sempat mulai.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (err) {
    console.error('Gagal mengunduh CSV', err)
  }
}

/**
 * Pratinjau besar satu tabel: dialog di dalam panel chat (bukan jendela baru).
 * Bertumpuk di atas seluruh panel — `.chat-panel` sudah `position: relative`, dan
 * leluhur yang tidak ber-`position` tidak ikut memotongnya. Bisa digeser dua arah.
 */
function PratinjauTabel({
  label,
  markdown,
  csv,
  children,
  onTutup
}: {
  label: string
  markdown: string
  csv: string
  children?: ReactNode
  onTutup: () => void
}): JSX.Element {
  const tutup = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    tutup.current?.focus({ preventScroll: true })
    // Ditangkap di fase capture supaya Esc hanya menutup pratinjau: tanpa ini,
    // pintasan Esc kanvas ikut jalan dan panel chat-nya ikut tertutup.
    const saatKunci = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onTutup()
    }
    window.addEventListener('keydown', saatKunci, true)
    return () => window.removeEventListener('keydown', saatKunci, true)
  }, [onTutup])

  return (
    <div
      className="chat-md-pratinjau"
      role="dialog"
      aria-label="Pratinjau tabel"
      onPointerDown={(e) => e.target === e.currentTarget && onTutup()}
    >
      <div className="chat-md-pratinjau-kotak">
        <div className="chat-md-pratinjau-atas">
          <b>Pratinjau tabel</b>
          <span className="chat-md-tabel-label">{label}</span>
          <TombolSalin ambilTeks={() => markdown} judul="Salin tabel sebagai Markdown" />
          <button
            type="button"
            className="chat-md-tombol"
            onClick={() => unduhCsv(csv, namaBerkasCsv(new Date()))}
          >
            Unduh CSV
          </button>
          <button
            type="button"
            ref={tutup}
            className="chat-md-tombol"
            onClick={onTutup}
            title="Tutup pratinjau"
          >
            ✕ Tutup
          </button>
        </div>
        <div className="chat-md-pratinjau-gulir">
          <table>{children}</table>
        </div>
      </div>
    </div>
  )
}

/**
 * Tabel jawaban AI: kepala bertombol (salin Markdown, unduh CSV, pratinjau besar),
 * badan yang bisa digeser dua arah, dan kepala tabel yang lengket saat digeser.
 * Isinya dibaca dari AST `node` yang diberikan `react-markdown`, bukan parse ulang.
 */
function Tabel({
  node,
  children
}: {
  node?: Element | undefined
  children?: ReactNode
}): JSX.Element {
  const isi = node === undefined ? { kepala: [], baris: [] } : bacaTabel(node)
  const [pratinjau, setPratinjau] = useState(false)
  const markdown = markdownDariTabel(isi)
  const csv = csvDariTabel(isi)
  const label =
    isi.kepala.length === 0
      ? 'Tabel'
      : `Tabel · ${isi.kepala.length} kolom · ${isi.baris.length} baris`

  return (
    <>
      <div className="chat-md-tabel">
        {isi.kepala.length > 0 && (
          <div className="chat-md-tabel-atas">
            <span className="chat-md-tabel-label">{label}</span>
            <TombolSalin ambilTeks={() => markdown} judul="Salin tabel sebagai Markdown" />
            <button
              type="button"
              className="chat-md-tombol"
              onClick={() => unduhCsv(csv, namaBerkasCsv(new Date()))}
              title="Unduh tabel sebagai berkas CSV"
            >
              Unduh CSV
            </button>
            <button
              type="button"
              className="chat-md-tombol"
              title="Perbesar tabel"
              aria-label="Perbesar tabel"
              onClick={() => setPratinjau(true)}
            >
              ⤢
            </button>
          </div>
        )}
        <div className="chat-md-tabel-gulir">
          <table>{children}</table>
        </div>
      </div>
      {/* Pratinjau di luar bingkai tabel: bingkai itu `overflow: hidden`. */}
      {pratinjau && (
        <PratinjauTabel
          label={label}
          markdown={markdown}
          csv={csv}
          onTutup={() => setPratinjau(false)}
        >
          {children}
        </PratinjauTabel>
      )}
    </>
  )
}

/**
 * Tautan di jawaban: path berkas jadi chip yang bisa diklik (T-082), tautan lain tetap
 * dibuka browser lewat `target="_blank"` (`setWindowOpenHandler` di main).
 */
function TautanA({ href, children }: { href?: string; children?: ReactNode }): JSX.Element {
  const berkas = useContext(KonteksBerkas)
  const tautan = bacaTautanBerkas(href)
  if (tautan !== null)
    return (
      <TautanBerkas tautan={tautan} berkas={berkas}>
        {children}
      </TautanBerkas>
    )
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

/**
 * Kode: di dalam blok kode diteruskan apa adanya (kelas `language-*`/`hljs` harus sampai
 * ke `BlokKode`), sedangkan kode sebaris yang isinya path berkas jadi chip (T-082).
 * Mode `ketat`: nama berkasnya harus jelas (ada titik atau nomor baris) supaya
 * `` `a/b` `` biasa tidak ikut jadi chip.
 */
function Kode({ className, children }: { className?: string; children?: ReactNode }): JSX.Element {
  const dalamBlok = useContext(KonteksBlokKode)
  const berkas = useContext(KonteksBerkas)
  const tautan =
    dalamBlok || (className ?? '').includes('language-')
      ? null
      : bacaTautanBerkas(teksPolos(children), { ketat: true })
  if (tautan === null) return <code className={className}>{children}</code>
  return <TautanBerkas tautan={tautan} berkas={berkas} />
}

/**
 * Pengganti sebagian elemen bawaan `react-markdown`:
 * - tautan selalu dibuka di browser (target `_blank` → `setWindowOpenHandler` di main),
 *   jadi klik tautan tidak mengalihkan jendela aplikasi; path berkas jadi chip (T-082);
 * - blok kode diberi label bahasa, tombol bungkus baris, dan tombol salin;
 * - tabel dapat kepala bertombol (salin Markdown, unduh CSV, pratinjau besar) dan
 *   bisa digeser dua arah dengan kepala tabel yang lengket.
 *
 * Sisanya diatur lewat CSS `.chat-md …` di `chat.css`. HTML mentah tidak dirender
 * (tanpa `rehype-raw`), jadi jawaban agent tidak bisa menyisipkan elemen ke panel.
 */
const BAGIAN: Components = {
  a: TautanA,
  code: Kode,
  pre: ({ children }) => <BlokKode>{children}</BlokKode>,
  table: ({ node, children }) => <Tabel node={node}>{children}</Tabel>
}

/**
 * Jawaban agent sebagai Markdown berformat: GFM (tabel, garis coret, tautan otomatis,
 * daftar tugas, catatan kaki), matematika KaTeX (`$…$` dan `$$…$$`), dan blok kode
 * berwarna.
 *
 * `hidup` = balon ini masih bertumbuh (streaming). Hanya di keadaan itu tanda markdown
 * yang belum selesai dirapikan lebih dulu (T-079); pesan yang sudah utuh tidak disentuh
 * supaya riwayat yang tersimpan tidak berubah saat digambar ulang.
 */
export function IsiMarkdown({
  teks,
  hidup = false,
  berkas
}: {
  teks: string
  hidup?: boolean
  /** Chat pemilik balon: path di luar folder kerjanya ditandai dan ditolak (T-082). */
  berkas?: InfoBerkasChat
}): JSX.Element {
  const isi = rapikanMathBlok(teks)
  return (
    <KonteksBerkas.Provider value={berkas}>
      <div className="chat-md">
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex, [rehypeHighlight, { detect: false, ignoreMissing: true }]]}
          components={BAGIAN}
        >
          {hidup ? rapikanSetengahJadi(isi) : isi}
        </ReactMarkdown>
      </div>
    </KonteksBerkas.Provider>
  )
}
