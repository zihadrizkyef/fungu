import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { JSX, KeyboardEvent as KunciReact } from 'react'
import { geserPilih, indeksPilih, saringOpsi, teksJumlah } from './pilih-cari'

export interface OpsiPilih {
  nilai: string
  label: string
  /** Keterangan pendukung di kanan nama; ikut dicari, mis. "paling cepat, tugas ringan" (A42). */
  ket?: string
}

interface Props {
  /** Tooltip chip. */
  judul: string
  /** Nama pilihan yang sedang aktif — selalu nama tegas, bukan "bawaan" (T-074). */
  label: string
  opsi: OpsiPilih[]
  nilai: string
  onPilih: (nilai: string) => void
  /** Kata satuan di kepala kolom cari, mis. `model` → "6 model". */
  satuan?: string
  /** Placeholder kolom cari; bawaan mengikuti `satuan`. */
  cariLabel?: string
  /** Tampilkan kolom cari (bawaan ya). Daftar tetap kecil (mis. mode izin) boleh mematikannya. */
  cari?: boolean
}

/**
 * Chip yang membuka daftar pilihan kecil di atasnya. Menggantikan `<select>` bawaan
 * Windows yang daftarnya tidak ikut tema (T-074).
 *
 * Sejak T-131 (A42) daftarnya punya kolom cari: mengetik menyaring nama/keterangan, ↑ ↓ tetap
 * jalan, Enter memakai yang disorot, Esc menutup tanpa menyentuh agent. Kolom cari selalu ada,
 * termasuk untuk daftar pendek (effort) — di situ ia cuma menemani, tidak menghalangi.
 *
 * Tanpa ikon di depan label (T-105): nama pilihan sudah tegas (T-074), dan emoji berwarna
 * per chip membuat baris komposer ramai tanpa menambah arti.
 */
export function PilihChip({
  judul,
  label,
  opsi,
  nilai,
  onPilih,
  satuan = 'pilihan',
  cariLabel,
  cari = true
}: Props): JSX.Element {
  const [buka, setBuka] = useState(false)
  /** Daftar dibuka rapat ke kanan bila chip sudah mepet tepi jendela. */
  const [rapatKanan, setRapatKanan] = useState(false)
  const [kueri, setKueri] = useState('')
  /** Baris yang disorot panah ↑ ↓ dan dipakai Enter. */
  const [sorot, setSorot] = useState(-1)
  const kotak = useRef<HTMLDivElement>(null)
  const isian = useRef<HTMLInputElement>(null)
  const butirSorot = useRef<HTMLButtonElement>(null)

  const hasil = useMemo(() => saringOpsi(opsi, kueri), [opsi, kueri])
  const sorotAman = hasil.length === 0 ? -1 : Math.min(Math.max(sorot, 0), hasil.length - 1)

  const tutup = useCallback((): void => {
    setBuka(false)
    // Pencarian dikosongkan saat ditutup, supaya daftar berikutnya mulai bersih (A42).
    setKueri('')
    setSorot(-1)
  }, [])

  const alihkan = (): void => {
    if (buka) {
      tutup()
      return
    }
    const kotakChip = kotak.current?.getBoundingClientRect()
    // 260 px = perkiraan lebar daftar; sisakan 12 px dari tepi jendela.
    if (kotakChip) setRapatKanan(kotakChip.left + 260 > window.innerWidth - 12)
    setKueri('')
    // Sorotan mulai dari pilihan yang sedang aktif supaya Enter tidak mengubah apa pun.
    const aktif = indeksPilih(opsi, nilai)
    setSorot(aktif < 0 ? 0 : aktif)
    setBuka(true)
  }

  // Klik di luar menutup daftar (Esc ditangani di kolom cari, di bawah).
  useEffect(() => {
    if (!buka) return
    const diLuar = (e: PointerEvent): void => {
      if (kotak.current && !kotak.current.contains(e.target as Node)) tutup()
    }
    document.addEventListener('pointerdown', diLuar)
    return () => document.removeEventListener('pointerdown', diLuar)
  }, [buka, tutup])

  // Kolom cari langsung siap diketik begitu daftar dibuka.
  useEffect(() => {
    if (buka) isian.current?.focus()
  }, [buka])

  // Sorotan selalu terlihat, termasuk saat daftar bergulir karena panah.
  useEffect(() => {
    butirSorot.current?.scrollIntoView({ block: 'nearest' })
  }, [sorotAman, hasil.length])

  const pilih = (i: number): void => {
    const o = hasil[i]
    if (o === undefined) return
    onPilih(o.nilai)
    tutup()
  }

  const kunci = (e: KunciReact<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      // Esc milik daftar: jangan diteruskan ke panel (bisa menghentikan agent, A04).
      e.preventDefault()
      e.stopPropagation()
      tutup()
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      setSorot(geserPilih(sorotAman, e.key === 'ArrowDown' ? 1 : -1, hasil.length))
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      e.stopPropagation()
      pilih(sorotAman)
    }
  }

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
        <div className="chat-pilih-daftar" role="listbox" aria-label={judul} onKeyDown={kunci}>
          {cari && (
            <div className="chat-pilih-cari">
              <svg
                className="chat-pilih-cari-ikon"
                width="11"
                height="11"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <circle cx="5" cy="5" r="3.4" />
                <path d="M7.6 7.6 L10.5 10.5" strokeLinecap="round" />
              </svg>
              <input
                ref={isian}
                type="text"
                value={kueri}
                placeholder={cariLabel ?? `Cari ${satuan} ...`}
                aria-label={`Cari ${satuan}`}
                onChange={(e) => {
                  setKueri(e.target.value)
                  setSorot(0)
                }}
              />
              <span className="chat-pilih-jumlah">{teksJumlah(hasil.length, satuan)}</span>
            </div>
          )}
          {hasil.length === 0 && (
            <p className="chat-pilih-kosong">Tidak ada yang cocok. Coba kata lain.</p>
          )}
          <div className="chat-pilih-isi">
            {hasil.map((o, i) => (
              <button
                key={o.nilai}
                type="button"
                role="option"
                aria-selected={o.nilai === nilai}
                ref={i === sorotAman ? butirSorot : undefined}
                className={`chat-pilih-opsi${o.nilai === nilai ? ' aktif' : ''}${
                  i === sorotAman ? ' sorot' : ''
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => i !== sorotAman && setSorot(i)}
                onClick={() => pilih(i)}
              >
                <span className="chat-pilih-tanda">{o.nilai === nilai ? '✓' : ''}</span>
                <span className="chat-pilih-teks">{o.label}</span>
                {o.ket !== undefined && o.ket !== '' && (
                  <span className="chat-pilih-ket">{o.ket}</span>
                )}
              </button>
            ))}
          </div>
          <div className="chat-pilih-kaki">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> pilih
            </span>
            <span>
              <kbd>Enter</kbd> pakai
            </span>
            <span>
              <kbd>Esc</kbd> tutup
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
