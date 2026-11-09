import { useState, type JSX } from 'react'
import { salinTeks } from './salin'
import type { BannerGalat as InfoBanner } from './banner-galat'

interface Props {
  info: InfoBanner
  /**
   * Ada pesan user terakhir yang belum terjawab: tombol ↻ Coba lagi muncul (B24).
   * Tanpa itu, resume tanpa pesan tidak mungkin (CLI `--resume` wajib pesan), jadi cukup
   * keterangan "kirim pesan lagi untuk melanjutkan".
   */
  adaPesanUlang: boolean
  /** Proses masih hidup (mis. galat dari provider yang prosesnya lanjut): tombol Hentikan tampil. */
  prosesHidup: boolean
  onCobaLagi: () => void
  onHentikan: () => void
}

/** Banner galat kaya di ujung aliran (T-136, B23) dan proses terputus (B24). */
export function BannerGalat({
  info,
  adaPesanUlang,
  prosesHidup,
  onCobaLagi,
  onHentikan
}: Props): JSX.Element {
  const [tersalin, setTersalin] = useState(false)
  const salin = (): void => {
    // Yang disalin: pesan + detail kalau ada — cukup untuk ditempel ke chat lain saat lapor.
    const isi = info.detail === null ? info.teks : `${info.teks}\n\n${info.detail}`
    void salinTeks(isi).then((ok) => {
      if (!ok) return
      setTersalin(true)
      window.setTimeout(() => setTersalin(false), 1400)
    })
  }
  return (
    <div className={`chat-banner-galat${info.terputus ? ' terputus' : ''}`} role="alert">
      <div className="chat-banner-galat-kepala">
        <span className="chat-banner-galat-ikon" aria-hidden="true">
          {info.terputus ? '✕' : '⚠'}
        </span>
        <b>{info.judul}</b>
      </div>
      <p className="chat-banner-galat-isi">{info.teks}</p>
      {info.detail !== null && (
        <details className="chat-banner-galat-detail">
          <summary>Detail</summary>
          <pre>{info.detail}</pre>
        </details>
      )}
      <div className="chat-banner-galat-aksi">
        {info.terputus && adaPesanUlang && (
          <button type="button" className="utama" onClick={onCobaLagi}>
            ↻ Coba lagi
          </button>
        )}
        {info.terputus && !adaPesanUlang && (
          <span className="ket">Kirim pesan lagi untuk melanjutkan.</span>
        )}
        {info.detail !== null && (
          <button type="button" onClick={salin}>
            {tersalin ? 'Tersalin' : 'Salin detail'}
          </button>
        )}
        {prosesHidup && (
          <button type="button" className="merah" onClick={onHentikan}>
            Hentikan
          </button>
        )}
      </div>
    </div>
  )
}
