import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'

export interface OpsiPilih {
  nilai: string
  label: string
}

interface Props {
  /** Tooltip chip. */
  judul: string
  /** Nama pilihan yang sedang aktif — selalu nama tegas, bukan "bawaan" (T-074). */
  label: string
  opsi: OpsiPilih[]
  nilai: string
  onPilih: (nilai: string) => void
}

/**
 * Chip yang membuka daftar pilihan kecil di atasnya. Menggantikan `<select>` bawaan
 * Windows yang daftarnya tidak ikut tema (T-074).
 *
 * Tanpa ikon di depan label (T-105): nama pilihan sudah tegas (T-074), dan emoji berwarna
 * per chip membuat baris komposer ramai tanpa menambah arti.
 */
export function PilihChip({ judul, label, opsi, nilai, onPilih }: Props): JSX.Element {
  const [buka, setBuka] = useState(false)
  /** Daftar dibuka rapat ke kanan bila chip sudah mepet tepi jendela. */
  const [rapatKanan, setRapatKanan] = useState(false)
  const kotak = useRef<HTMLDivElement>(null)

  const alihkan = (): void => {
    if (!buka) {
      const kotakChip = kotak.current?.getBoundingClientRect()
      // 250 px = perkiraan lebar daftar; sisakan 12 px dari tepi jendela.
      if (kotakChip) setRapatKanan(kotakChip.left + 250 > window.innerWidth - 12)
    }
    setBuka((lama) => !lama)
  }

  // Klik di luar atau Esc menutup daftar.
  useEffect(() => {
    if (!buka) return
    const diLuar = (e: PointerEvent): void => {
      if (kotak.current && !kotak.current.contains(e.target as Node)) setBuka(false)
    }
    const tombol = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setBuka(false)
    }
    document.addEventListener('pointerdown', diLuar)
    document.addEventListener('keydown', tombol)
    return () => {
      document.removeEventListener('pointerdown', diLuar)
      document.removeEventListener('keydown', tombol)
    }
  }, [buka])

  return (
    <div
      className={`chat-pilih${buka ? ' buka' : ''}${rapatKanan ? ' rapat-kanan' : ''}`}
      ref={kotak}
    >
      <button
        type="button"
        className="chat-chip chat-pilih-tombol"
        title={judul}
        aria-haspopup="listbox"
        aria-expanded={buka}
        onClick={alihkan}
      >
        <span className="chat-pilih-label">{label}</span>
        <svg
          className="chat-pilih-panah"
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 3.5 5 6.5 8 3.5" />
        </svg>
      </button>
      {buka && (
        <div className="chat-pilih-daftar" role="listbox" aria-label={judul}>
          {opsi.map((o) => (
            <button
              key={o.nilai}
              type="button"
              role="option"
              aria-selected={o.nilai === nilai}
              className={`chat-pilih-opsi${o.nilai === nilai ? ' aktif' : ''}`}
              onClick={() => {
                onPilih(o.nilai)
                setBuka(false)
              }}
            >
              <span className="chat-pilih-tanda">{o.nilai === nilai ? '✓' : ''}</span>
              <span className="chat-pilih-teks">{o.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
