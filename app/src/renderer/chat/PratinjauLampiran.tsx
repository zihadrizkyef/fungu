/**
 * Pratinjau lampiran non-gambar di dalam panel chat (T-129, GAP-FITUR A23).
 *
 * Mengikuti pola `PratinjauGambar` (T-081): dialog di dalam panel, bukan jendela baru. PDF
 * dibuka dengan penampil bawaan Chromium/Electron lewat `<iframe>` ke URL `blob:`, video
 * diputar di tempat, dan teks ditampilkan monospace bergulir. Esc/klik latar menutup dan
 * Esc tidak diteruskan ke panel (agent tidak ikut berhenti).
 */
import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { labelUkuran } from './lampiran-ui'
import {
  BATAS_PRATINJAU_TEKS,
  byteDariBase64,
  isiTeksLampiran,
  jenisPratinjau,
  labelJenisBerkas
} from './pratinjau-lampiran'

/** Satu lampiran yang mau dipratinjau; isinya masih di memori renderer (belum terkirim). */
export interface BerkasPratinjau {
  nama: string
  mime: string
  /** Isi base64 tanpa awalan `data:`. */
  data: string
  ukuran: number
}

export function PratinjauLampiran({
  berkas,
  onTutup
}: {
  berkas: BerkasPratinjau
  onTutup: () => void
}): JSX.Element {
  const jenis = jenisPratinjau(berkas.mime, berkas.nama)
  /** URL `blob:` untuk PDF/video; dibuat sekali lalu dilepas saat dialog ditutup. */
  const [url, setUrl] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const tutup = useRef<HTMLButtonElement | null>(null)

  const isiTeks = useMemo(
    () => (jenis === 'teks' ? isiTeksLampiran(berkas) : null),
    [jenis, berkas]
  )

  useEffect(() => {
    tutup.current?.focus({ preventScroll: true })
    // Fase capture, sama seperti pratinjau tabel dan gambar: Esc hanya menutup dialog ini.
    const saatKunci = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onTutup()
    }
    window.addEventListener('keydown', saatKunci, true)
    return () => window.removeEventListener('keydown', saatKunci, true)
  }, [onTutup])

  useEffect(() => {
    if (jenis !== 'pdf' && jenis !== 'video') return
    const bytes = byteDariBase64(berkas.data)
    if (bytes.length === 0) return
    // Salin ke ArrayBuffer sendiri: `bytes.buffer` bisa ArrayBufferLike, bukan BlobPart.
    const isi = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer
    const blob = new Blob([isi], { type: berkas.mime || 'application/octet-stream' })
    const alamat = URL.createObjectURL(blob)
    setUrl(alamat)
    return () => {
      URL.revokeObjectURL(alamat)
      setUrl(null)
    }
  }, [jenis, berkas.data, berkas.mime])

  const keterangan = `${labelJenisBerkas(berkas.mime, berkas.nama)} · ${labelUkuran(berkas.ukuran)}`

  return (
    <div
      className="chat-md-pratinjau"
      role="dialog"
      aria-label={`Pratinjau ${berkas.nama}`}
      onPointerDown={(e) => e.target === e.currentTarget && onTutup()}
    >
      <div className="chat-md-pratinjau-kotak">
        <div className="chat-md-pratinjau-atas">
          <b>Pratinjau</b>
          <span className="chat-pratinjau-nama" title={berkas.nama}>
            {berkas.nama}
          </span>
          <span className="chat-pratinjau-sp" />
          <span className="chat-pratinjau-ket">{keterangan}</span>
          <button
            ref={tutup}
            type="button"
            className="chat-md-tombol"
            title="Tutup pratinjau (Esc)"
            aria-label="Tutup pratinjau"
            onClick={onTutup}
          >
            ✕
          </button>
        </div>
        <div className="chat-pratinjau-isi">
          {jenis === 'pdf' && url !== null && (
            <iframe className="chat-pratinjau-pdf" src={url} title={`Pratinjau ${berkas.nama}`} />
          )}
          {jenis === 'pdf' && url === null && (
            <p className="chat-pratinjau-pesan">
              Berkas PDF ini kosong, jadi tidak ada yang bisa dilihat.
            </p>
          )}
          {jenis === 'video' && url !== null && (
            <video
              className="chat-pratinjau-video"
              src={url}
              controls
              preload="metadata"
              onError={() =>
                setGalat('Videonya tidak bisa diputar di Fungu (format ini belum didukung).')
              }
            />
          )}
          {jenis === 'video' && url === null && (
            <p className="chat-pratinjau-pesan">
              Berkas video ini kosong, jadi tidak ada yang bisa diputar.
            </p>
          )}
          {jenis === 'video' && galat !== null && <p className="chat-pratinjau-pesan">{galat}</p>}
          {jenis === 'teks' && isiTeks !== null && (
            <>
              {isiTeks.keadaan === 'teks' && (
                <pre className="chat-pratinjau-teks">{isiTeks.teks}</pre>
              )}
              {isiTeks.keadaan === 'biner' && (
                <p className="chat-pratinjau-pesan">
                  Isi berkas ini bukan teks, jadi tidak ditampilkan. Kirim saja kalau agent perlu
                  membacanya.
                </p>
              )}
              {isiTeks.keadaan === 'kebesaran' && (
                <p className="chat-pratinjau-pesan">
                  Berkasnya {labelUkuran(isiTeks.ukuran)}, sedangkan pratinjau teks dibatasi{' '}
                  {labelUkuran(BATAS_PRATINJAU_TEKS)}. Kirim saja kalau agent perlu membacanya utuh.
                </p>
              )}
              {isiTeks.keadaan === 'kosong' && (
                <p className="chat-pratinjau-pesan">Berkas teks ini kosong.</p>
              )}
            </>
          )}
          {jenis === 'lain' && (
            <p className="chat-pratinjau-pesan">
              Jenis berkas ini belum bisa dipratinjau di Fungu. Namanya tetap ikut terkirim dan
              agent bisa membukanya sendiri.
            </p>
          )}
          {jenis === 'gambar' && (
            <p className="chat-pratinjau-pesan">
              Gambar dipratinjau lewat penampil gambar (klik thumbnail-nya).
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
