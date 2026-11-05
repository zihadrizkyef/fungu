import type { JSX } from 'react'
import type { Components } from 'react-markdown'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/**
 * Pengganti sebagian elemen bawaan `react-markdown`:
 * - tautan selalu dibuka di browser (target `_blank` → `setWindowOpenHandler` di main),
 *   jadi klik tautan tidak mengalihkan jendela aplikasi;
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
  table: ({ children }) => (
    <div className="chat-md-tabel">
      <table>{children}</table>
    </div>
  )
}

/** Jawaban agent sebagai Markdown berformat (GFM: tabel, garis coret, tautan otomatis). */
export function IsiMarkdown({ teks }: { teks: string }): JSX.Element {
  return (
    <div className="chat-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={BAGIAN}>
        {teks}
      </ReactMarkdown>
    </div>
  )
}
