import { useEffect, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import { idDiagramBaru, kodeDiagramKosong, temaMermaid } from './diagram-mermaid'

type Hasil = { jenis: 'svg'; svg: string } | { jenis: 'galat'; pesan: string }

/** Tema aplikasi saat ini; ikut berubah kalau user mengganti tema. */
function useTemaAplikasi(): string | undefined {
  const [tema, setTema] = useState(document.documentElement.dataset.theme)
  useEffect(() => {
    const pengamat = new MutationObserver(() => setTema(document.documentElement.dataset.theme))
    pengamat.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    })
    return () => pengamat.disconnect()
  }, [])
  return tema
}

/**
 * Diagram Mermaid (flowchart, sequence, gantt, dll.) dari blok ```mermaid.
 * - Pustaka dimuat malas (`import()`), jadi tidak menambah beban saat aplikasi dibuka.
 * - `securityLevel: 'strict'`: Mermaid menyaring SVG-nya sendiri, tanpa klik/skrip.
 * - Selagi jawaban masih mengalir (`hidup`) atau kode gagal dibaca, yang tampil blok
 *   kode biasa (`cadangan`), supaya diagram setengah jadi tidak berkedip galat.
 */
export function DiagramMermaid({
  kode,
  hidup,
  cadangan
}: {
  kode: string
  hidup: boolean
  cadangan: ReactNode
}): JSX.Element {
  const tema = useTemaAplikasi()
  const [hasil, setHasil] = useState<Hasil | null>(null)
  const kosong = kodeDiagramKosong(kode)

  useEffect(() => {
    if (hidup || kosong) return
    let batal = false
    void (async () => {
      try {
        const { default: mermaid } = await import('mermaid')
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: temaMermaid(tema),
          fontFamily: 'inherit'
        })
        const { svg } = await mermaid.render(idDiagramBaru(), kode)
        if (!batal) setHasil({ jenis: 'svg', svg })
      } catch (err) {
        if (!batal) {
          const pesan = err instanceof Error ? err.message : String(err)
          setHasil({ jenis: 'galat', pesan })
        }
      }
    })()
    return () => {
      batal = true
    }
  }, [kode, hidup, kosong, tema])

  if (hidup || kosong || hasil === null) return <>{cadangan}</>
  if (hasil.jenis === 'galat') {
    return (
      <div className="chat-mermaid-galat">
        <div className="chat-mermaid-galat-judul">
          Diagram belum bisa digambar. Kodenya ditampilkan apa adanya.
        </div>
        {cadangan}
      </div>
    )
  }
  return (
    <div className="chat-mermaid" role="img" aria-label="Diagram">
      <div className="chat-mermaid-isi" dangerouslySetInnerHTML={{ __html: hasil.svg }} />
    </div>
  )
}
