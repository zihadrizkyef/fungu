import { useEffect, useRef } from 'react'
import type { JSX, KeyboardEvent } from 'react'
import { AMBANG_BLOKIR } from './konteks'

interface Props {
  /** Persen jendela konteks yang sudah terpakai. */
  persen: number
  /** Nama model tujuan, mis. "Opus 5". */
  modelKe: string
  /** Di atas 95% tombol "Tetap ganti" tidak ditawarkan sama sekali (A44). */
  bolehTetap: boolean
  /** Batal (bawaan, Esc): model tidak diganti. */
  onBatal: () => void
  /** Ringkas percakapan dulu: `/compact` dikirim sebagai pesan. */
  onCompact: () => void
  /** Tetap ganti walau konteks hampir penuh. */
  onTetap: () => void
}

/**
 * Pengaman ganti model saat jendela konteks hampir penuh (T-131, A44). Mengganti model di tengah
 * percakapan bisa memotong riwayat tanpa user sadari; dialog ini menahan sebentar dan menawarkan
 * ringkas dulu. Bentuk mengikuti `DialogAntre` dan mockup `Fungu Komposer Gap.html` A44.
 */
export function DialogKonteks({
  persen,
  modelKe,
  bolehTetap,
  onBatal,
  onCompact,
  onTetap
}: Props): JSX.Element {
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
      <div
        className="chat-dialog chat-dialog-konteks"
        role="alertdialog"
        aria-modal="true"
        aria-label="Konteks hampir penuh"
      >
        <h4>Konteks hampir penuh ({persen}%)</h4>
        <p>
          Lanjutkan dengan {modelKe}? Sisa ruang bisa habis di tengah giliran.
          {!bolehTetap && (
            <>
              {' '}
              Di atas {AMBANG_BLOKIR}% penggantian model ditahan, supaya percakapan tidak terpotong
              tanpa kamu sadari.
            </>
          )}
        </p>
        <div className="chat-dialog-saran">
          <div>
            <b>/compact</b>
            Ringkas percakapan dulu; sisa ruang biasanya balik lega. Setelah itu pilih modelnya
            lagi.
          </div>
        </div>
        <div className="chat-dialog-aksi">
          <button type="button" ref={batal} onClick={onBatal}>
            Batal
          </button>
          <button type="button" onClick={onCompact}>
            Jalankan /compact
          </button>
          {bolehTetap && (
            <button type="button" className="utama" onClick={onTetap}>
              Tetap ganti
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
