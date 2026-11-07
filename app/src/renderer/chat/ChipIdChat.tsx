import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { labelIdChat, teksIdChat } from './id-chat'
import { salinTeks } from './salin'

/**
 * Chip `#ID` di kepala panel chat (T-096): klik menyalin ID chat supaya bisa ditempel ke agent
 * untuk debugging (`scripts/bedah-chat.js`). Berubah jadi "✓ tersalin" sebentar sebagai tanda.
 */
export function ChipIdChat({ id }: { id: number }): JSX.Element {
  const [tersalin, setTersalin] = useState(false)
  const waktu = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(waktu.current), [])

  const salin = (): void => {
    void salinTeks(teksIdChat(id)).then((berhasil) => {
      if (!berhasil) return
      setTersalin(true)
      window.clearTimeout(waktu.current)
      waktu.current = window.setTimeout(() => setTersalin(false), 1400)
    })
  }

  return (
    <button
      type="button"
      className={`chat-idchip${tersalin ? ' ok' : ''}`}
      title="Salin ID chat"
      aria-label={`Salin ID chat ${id}`}
      onClick={salin}
    >
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" />
        <path d="M10.5 3.5v-.2A1.8 1.8 0 0 0 8.7 1.5H3.8A1.8 1.8 0 0 0 2 3.3v4.9a1.8 1.8 0 0 0 1.8 1.8h.2" />
      </svg>
      <span>{tersalin ? '✓ tersalin' : labelIdChat(id)}</span>
    </button>
  )
}
