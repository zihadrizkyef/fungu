import { useEffect, useRef } from 'react'
import type { JSX, KeyboardEvent } from 'react'

interface Props {
  /** Judul ringkas, mis. "Hapus 3 pesan antrean?" */
  judul: string
  /** Kenapa dialog muncul: tombol Kosongkan, atau user mengirim pesan biasa (A15). */
  cara: 'kosongkan' | 'kirim'
  /** Batal (bawaan, Esc): tidak ada yang berubah. */
  onBatal: () => void
  /** Buang seluruh antrean; kalau `cara` = kirim, pesan di kotak tulis lalu dikirim. */
  onHapus: () => void
}

/**
 * Dialog ringkas "Hapus N pesan antrean?" (A15). Bentuknya mengikuti dialog kanvas
 * (`kanvas/DialogKelola.tsx`): tirai, kartu di tengah, Esc atau klik di luar menutup, dan
 * Batal yang langsung fokus. Ditampilkan di dalam panel chat, bukan jendela baru.
 */
export function DialogAntre({ judul, cara, onBatal, onHapus }: Props): JSX.Element {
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
      <div className="chat-dialog" role="alertdialog" aria-modal="true" aria-label={judul}>
        <h4>{judul}</h4>
        <p>
          {cara === 'kirim'
            ? 'Pesan yang antre akan dibuang, lalu pesan di kotak tulis dikirim sekarang.'
            : 'Pesan yang antre akan dibuang. Pesan di kotak tulis tetap, jadi kamu bisa mengirimnya seperti biasa.'}
        </p>
        <div className="chat-dialog-aksi">
          <button type="button" ref={batal} onClick={onBatal}>
            Batal
          </button>
          <button type="button" className="bahaya" onClick={onHapus}>
            Hapus antrean
          </button>
        </div>
      </div>
    </div>
  )
}
