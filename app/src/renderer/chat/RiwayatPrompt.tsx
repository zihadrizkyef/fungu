import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import { labelWaktu, type EntriRiwayat } from './komposer'

interface Props {
  /** Prompt terkirim chat ini, terbaru di depan. */
  daftar: EntriRiwayat[]
  /** Baris yang sedang disorot; null = kembali ke kotak tulis (draf). */
  pilih: number | null
  onPilih: (teks: string) => void
  onSorot: (i: number) => void
}

/**
 * Daftar prompt terakhir chat ini, muncul di atas kotak tulis saat ↑ ditekan (A02).
 * Bentuknya mengikuti menu pemicu supaya keduanya terasa satu keluarga.
 */
export function RiwayatPrompt({ daftar, pilih, onPilih, onSorot }: Props): JSX.Element {
  const terpilih = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    terpilih.current?.scrollIntoView({ block: 'nearest' })
  }, [pilih, daftar.length])

  const sekarang = Date.now()
  return (
    <div className="chat-riwayat" role="listbox" aria-label="Riwayat prompt">
      <div className="chat-riwayat-kepala">
        <b>Riwayat prompt</b>
        <span className="chat-riwayat-sp" />
        <span>{daftar.length} terakhir</span>
      </div>
      <div className="chat-riwayat-daftar">
        {daftar.map((e, i) => (
          <button
            key={`${e.waktu}-${i}`}
            type="button"
            role="option"
            aria-selected={i === pilih}
            ref={i === pilih ? terpilih : undefined}
            className="chat-riwayat-butir"
            // mouseDown: jangan sampai kotak tulis kehilangan fokus sebelum pilihannya dipakai.
            onMouseDown={(ev) => {
              ev.preventDefault()
              onPilih(e.teks)
            }}
            onMouseMove={() => i !== pilih && onSorot(i)}
          >
            <span className="chat-riwayat-teks">{e.teks}</span>
            <span className="chat-riwayat-waktu">{labelWaktu(e.waktu, sekarang)}</span>
          </button>
        ))}
      </div>
      <div className="chat-riwayat-kaki">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> pilih
        </span>
        <span>
          <kbd>Enter</kbd> masukkan
        </span>
        <span>
          <kbd>Esc</kbd> tutup
        </span>
        <span className="chat-riwayat-asal">disimpan per chat</span>
      </div>
    </div>
  )
}
