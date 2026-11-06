import { useEffect, useState } from 'react'
import type { JSX, KeyboardEvent, ReactNode } from 'react'
import type { TautanBerkas as Tautan } from '@shared/berkas'
import { pesanGalatBerkas, type InfoBerkasChat } from './berkas-chat'

/** Lama catatan galat tampil di layar (ms). */
const LAMA_CATATAN = 2600

/**
 * Chip untuk satu path berkas di jawaban agent (T-082).
 * Klik = langsung tampilkan berkasnya di Explorer, tanpa menu. Kalau gagal, muncul satu
 * baris catatan singkat di sebelah chip.
 */
export function TautanBerkas({
  tautan,
  berkas,
  children
}: {
  tautan: Tautan
  berkas?: InfoBerkasChat | undefined
  children?: ReactNode
}): JSX.Element {
  const [galat, setGalat] = useState<string | null>(null)

  const label = children ?? tautan.path

  useEffect(() => {
    if (galat === null) return
    const t = window.setTimeout(() => setGalat(null), LAMA_CATATAN)
    return () => window.clearTimeout(t)
  }, [galat])

  const buka = (): void => {
    setGalat(null)
    void window.fungu.berkas
      .buka({
        node_id: berkas?.nodeId ?? 0,
        path: tautan.path,
        baris: tautan.baris,
        mode: 'explorer',
        editor: null
      })
      .catch((err: unknown) => setGalat(pesanGalatBerkas(err)))
  }

  const saatKunci = (e: KeyboardEvent<HTMLSpanElement>): void => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    buka()
  }

  return (
    <span className="chat-berkas">
      <span
        className="chat-berkas-chip"
        role="button"
        tabIndex={0}
        title={`${tautan.path}\nKlik: tampilkan di Explorer`}
        onClick={buka}
        onKeyDown={saatKunci}
      >
        <span className="chat-berkas-tanda">📄</span>
        <span className="chat-berkas-label">{label}</span>
        {tautan.baris !== null && <span className="chat-berkas-baris">:{tautan.baris}</span>}
      </span>
      {galat !== null && <span className="chat-berkas-catatan">{galat}</span>}
    </span>
  )
}
