import { useEffect, useRef } from 'react'
import type { JSX, KeyboardEvent } from 'react'

interface Props {
  /** Nama chat sumber fork, tampil di dialog. */
  namaSumber: string
  /** true = chat baru sedang dibuat; tombolnya dikunci. */
  sibuk: boolean
  onBatal: () => void
  onBuat: () => void
}

/**
 * Dialog "Buat chat baru dari sini?" untuk aksi fork (T-132, B03). Bentuknya sama dengan
 * DialogAntre: tirai, kartu di tengah, Esc atau klik di luar menutup, Batal yang fokus.
 */
export function DialogFork({ namaSumber, sibuk, onBatal, onBuat }: Props): JSX.Element {
  const batal = useRef<HTMLButtonElement>(null)
  useEffect(() => batal.current?.focus(), [])

  const saatKunci = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onBatal()
  }

  return (
    <div
      className="chat-lapis"
      onPointerDown={(e) => e.target === e.currentTarget && onBatal()}
      onKeyDown={saatKunci}
    >
      <div className="chat-dialog" role="alertdialog" aria-modal="true" aria-label="Buat chat baru dari pesan ini">
        <h4>Buat chat baru dari sini?</h4>
        <p>
          Chat baru dibuat di bawah chat ini di kanvas, lalu potongan percakapan sampai pesan
          ini disisipkan sebagai konteks pertamanya — ditandai jelas “Dilanjutkan dari chat
          “{namaSumber}””.
        </p>
        <div className="chat-dialog-aksi">
          <button type="button" ref={batal} onClick={onBatal}>
            Batal
          </button>
          <button type="button" className="utama" disabled={sibuk} onClick={onBuat}>
            {sibuk ? 'Membuat…' : 'Buat chat baru'}
          </button>
        </div>
      </div>
    </div>
  )
}
