import { isValidElement, useRef, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import type { Components } from 'react-markdown'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { rapikanMathBlok, rapikanSetengahJadi } from './markdown-rapi'

/** Bahasa dari anak `<code className="language-ts hljs">` di dalam blok kode. */
function bahasaDari(anak: ReactNode): string | null {
  if (!isValidElement<{ className?: string }>(anak)) return null
  const kelas = anak.props.className ?? ''
  const cocok = /language-([\w+-]+)/.exec(kelas)
  return cocok ? cocok[1]! : null
}

/** Salin teks ke clipboard; `navigator.clipboard` bisa tak tersedia di halaman `file://`. */
async function salinTeks(teks: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(teks)
    return
  } catch {
    // Lanjut ke cara lama di bawah.
  }
  const kotak = document.createElement('textarea')
  kotak.value = teks
  kotak.style.position = 'fixed'
  kotak.style.opacity = '0'
  document.body.append(kotak)
  kotak.select()
  document.execCommand('copy')
  kotak.remove()
}

/**
 * Blok kode: label bahasa, tombol bungkus baris, dan tombol salin.
 * Pewarnaan sintaksnya dari `rehype-highlight` (kelas `hljs-*`), warnanya di `chat.css`.
 */
function BlokKode({ children }: { children?: ReactNode }): JSX.Element {
  const pre = useRef<HTMLPreElement | null>(null)
  const [tersalin, setTersalin] = useState(false)
  const [dibungkus, setDibungkus] = useState(false)
  const bahasa = bahasaDari(children)

  const salin = (): void => {
    const teks = pre.current?.textContent ?? ''
    void salinTeks(teks).then(() => {
      setTersalin(true)
      window.setTimeout(() => setTersalin(false), 1400)
    })
  }

  return (
    <div className={`chat-md-blok${dibungkus ? ' dibungkus' : ''}`}>
      <div className="chat-md-blok-atas">
        {bahasa !== null && <span className="chat-md-blok-bahasa">{bahasa}</span>}
        <button
          type="button"
          className="chat-md-blok-tombol"
          title={dibungkus ? 'Jangan bungkus baris' : 'Bungkus baris panjang'}
          onClick={() => setDibungkus((b) => !b)}
        >
          {dibungkus ? '↩' : '⤶'}
        </button>
        <button type="button" className="chat-md-blok-tombol" onClick={salin}>
          {tersalin ? '✓ Tersalin' : 'Salin'}
        </button>
      </div>
      <pre ref={pre}>{children}</pre>
    </div>
  )
}

/**
 * Pengganti sebagian elemen bawaan `react-markdown`:
 * - tautan selalu dibuka di browser (target `_blank` → `setWindowOpenHandler` di main),
 *   jadi klik tautan tidak mengalihkan jendela aplikasi;
 * - blok kode diberi label bahasa, tombol bungkus baris, dan tombol salin;
 * - tabel dibungkus pembungkus yang bisa digeser ke samping kalau isinya lebar.
 *
 * Sisanya diatur lewat CSS `.chat-md …` di `chat.css`. HTML mentah tidak dirender
 * (tanpa `rehype-raw`), jadi jawaban agent tidak bisa menyisipkan elemen ke panel.
 */
const BAGIAN: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
  pre: ({ children }) => <BlokKode>{children}</BlokKode>,
  table: ({ children }) => (
    <div className="chat-md-tabel">
      <table>{children}</table>
    </div>
  )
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
  hidup = false
}: {
  teks: string
  hidup?: boolean
}): JSX.Element {
  const isi = rapikanMathBlok(teks)
  return (
    <div className="chat-md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, [rehypeHighlight, { detect: false, ignoreMissing: true }]]}
        components={BAGIAN}
      >
        {hidup ? rapikanSetengahJadi(isi) : isi}
      </ReactMarkdown>
    </div>
  )
}
