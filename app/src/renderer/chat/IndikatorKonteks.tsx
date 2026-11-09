import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { formatToken } from '../kanvas/pemakaian'
import {
  judulChipKonteks,
  rincianKonteks,
  teksChipKonteks,
  tingkatKonteks,
  type AngkaKonteks
} from './konteks'

interface Props {
  angka: AngkaKonteks
  /** Nama model yang sedang dipakai, untuk kepala rincian. */
  labelModel: string
  /** Jumlah token semua giliran chat ini (T-051); null = belum ada pemakaian. */
  tokenChat?: number | null
}

/**
 * Indikator jendela konteks di dekat pemilih model (T-131, A45): persen kecil, klik untuk
 * rincian token terpakai/total/sisa. Warnanya jadi merah begitu lewat 80%, sama dengan chip
 * yang menghidupkan pengaman ganti model (A44). Angkanya dari `result` giliran terakhir.
 */
export function IndikatorKonteks({ angka, labelModel, tokenChat = null }: Props): JSX.Element {
  const [buka, setBuka] = useState(false)
  const kotak = useRef<HTMLDivElement>(null)

  // Klik di luar menutup rincian.
  useEffect(() => {
    if (!buka) return
    const diLuar = (e: PointerEvent): void => {
      if (kotak.current && !kotak.current.contains(e.target as Node)) setBuka(false)
    }
    document.addEventListener('pointerdown', diLuar)
    return () => document.removeEventListener('pointerdown', diLuar)
  }, [buka])

  // Esc menutup rincian sebelum menyentuh agent; jangan diteruskan ke pilihan node kanvas.
  useEffect(() => {
    if (!buka) return
    const tombol = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setBuka(false)
    }
    document.addEventListener('keydown', tombol, true)
    return () => document.removeEventListener('keydown', tombol, true)
  }, [buka])

  const tingkat = tingkatKonteks(angka.persen)
  const persen = angka.persen ?? 0
  return (
    <div className="chat-konteks" ref={kotak}>
      <button
        type="button"
        className={`chat-chip chat-konteks-chip ${tingkat}`}
        title={judulChipKonteks(angka)}
        aria-haspopup="dialog"
        aria-expanded={buka}
        onClick={() => setBuka((lama) => !lama)}
      >
        <span className="chat-konteks-bilah" aria-hidden="true">
          <i style={{ width: `${persen}%` }} />
        </span>
        {teksChipKonteks(angka)}
      </button>
      {buka && (
        <div
          className="chat-konteks-pop"
          role="dialog"
          aria-label={`Jendela konteks ${labelModel}`}
        >
          <div className="chat-konteks-kepala">
            <b>Jendela konteks</b>
            <span className="chat-konteks-sp" />
            <span>{labelModel}</span>
          </div>
          <div className="chat-konteks-rincian">
            {rincianKonteks(angka).map((b, i) => (
              <div key={b.label}>
                <div className="chat-konteks-baris">
                  <span>{b.label}</span>
                  <b>{b.nilai}</b>
                </div>
                {/* Batang besar tepat di bawah "Terpakai", seperti mockup A45. */}
                {i === 0 && angka.persen !== null && (
                  <div className="chat-konteks-besar" aria-hidden="true">
                    <i className={`${tingkat}`} style={{ width: `${persen}%` }} />
                  </div>
                )}
              </div>
            ))}
            {/* Angka kumulatif chat (T-051) tetap terlihat di sini, bukan sebagai chip kedua di kepala panel. */}
            {tokenChat !== null && (
              <div className="chat-konteks-baris chat-konteks-kumulatif">
                <span>Total token chat</span>
                <b>{formatToken(tokenChat)} token</b>
              </div>
            )}
          </div>
          <div className="chat-konteks-kaki">Diperbarui tiap giliran selesai</div>
        </div>
      )}
    </div>
  )
}
