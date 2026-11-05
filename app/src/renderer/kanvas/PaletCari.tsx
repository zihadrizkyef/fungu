import { useEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import type { HasilCari, JawabanCari } from '@shared/tipe'
import { geserPilihan, infoCari, keteranganHasil } from './cari'
import { LABEL_STATUS, WARNA_STATUS } from './pohon'

interface Props {
  onPilih: (hasil: HasilCari) => void
  onTutup: () => void
}

/** Jeda setelah ketikan terakhir sebelum mencari, supaya tidak mencari tiap huruf. */
const JEDA_MS = 150

/**
 * Palet pencarian cepat (Ctrl K, T-052): nama grup/chat, ringkasan, dan isi percakapan, termasuk
 * arsip. ↑↓ memilih, Enter membuka, Esc menutup. Mengikuti mockup `Fungu Chat Menumpuk.html`.
 */
export function PaletCari({ onPilih, onTutup }: Props): JSX.Element {
  const [teks, setTeks] = useState('')
  const [jawaban, setJawaban] = useState<JawabanCari | null>(null)
  const [memuat, setMemuat] = useState(true)
  const [galat, setGalat] = useState<string | null>(null)
  const [pilih, setPilih] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => input.current?.focus(), [])

  // Cari setelah jeda; jawaban yang datang terlambat dari ketikan lama dibuang.
  useEffect(() => {
    let batal = false
    setMemuat(true)
    const t = setTimeout(
      () => {
        window.fungu.node
          .cari({ teks })
          .then((j) => {
            if (batal) return
            setJawaban(j)
            setGalat(null)
            setPilih(0)
          })
          .catch((err: unknown) => {
            if (!batal) setGalat(err instanceof Error ? err.message : String(err))
          })
          .finally(() => !batal && setMemuat(false))
      },
      teks === '' ? 0 : JEDA_MS
    )
    return () => {
      batal = true
      clearTimeout(t)
    }
  }, [teks])

  const hasil = jawaban?.hasil ?? []

  const saatKunci = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onTutup()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setPilih((p) => geserPilihan(p, e.key === 'ArrowDown' ? 1 : -1, hasil.length))
    } else if (e.key === 'Enter' && hasil[pilih]) {
      e.preventDefault()
      onPilih(hasil[pilih])
    }
  }

  return (
    <div
      className="kan-cari"
      onPointerDown={(e) => e.target === e.currentTarget && onTutup()}
      onKeyDown={saatKunci}
    >
      <div className="kan-cari-kotak" role="dialog" aria-modal="true" aria-label="Cari chat">
        <input
          ref={input}
          value={teks}
          placeholder="Cari grup, chat, dan isi percakapan, termasuk arsip…"
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          aria-label="Kata yang dicari"
          onChange={(e) => setTeks(e.target.value)}
        />
        <div className="kan-cari-hasil" role="listbox">
          {galat !== null ? (
            <div className="kan-cari-kosong">Gagal mencari: {galat}</div>
          ) : jawaban !== null && hasil.length === 0 ? (
            <div className="kan-cari-kosong">Tidak ketemu.</div>
          ) : (
            hasil.map((h, i) => (
              <button
                key={h.node_id}
                type="button"
                role="option"
                aria-selected={i === pilih}
                className={`kan-hit${i === pilih ? ' on' : ''}`}
                onMouseEnter={() => setPilih(i)}
                onClick={() => onPilih(h)}
              >
                <span>{h.jenis === 'grup' ? '📁' : '💬'}</span>
                <span className="kan-hit-badan">
                  <span className="kan-hit-nama">{h.nama}</span>
                  <span className="kan-hit-ket">{keteranganHasil(h)}</span>
                </span>
                {h.diarsip ? (
                  <span className="kan-hit-tag">🗄️ Arsip</span>
                ) : h.jenis === 'grup' ? (
                  <span className="kan-hit-tag">Grup</span>
                ) : h.status ? (
                  <span className="kan-pill" style={{ background: WARNA_STATUS[h.status] }}>
                    {LABEL_STATUS[h.status]}
                  </span>
                ) : null}
              </button>
            ))
          )}
        </div>
        <div className="kan-cari-kaki">
          <span>{infoCari(teks, jawaban, memuat)}</span>
          <span>↑↓ pilih · Enter buka · Esc tutup</span>
        </div>
      </div>
    </div>
  )
}
