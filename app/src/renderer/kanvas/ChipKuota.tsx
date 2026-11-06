import { useEffect, useRef, useState, type JSX } from 'react'
import type { JendelaKuota, RingkasPemakaian } from '@shared/tipe'
import { Ikon } from './ikon'
import {
  formatToken,
  formatUsd,
  jendelaUtama,
  labelReset,
  levelKuota,
  sisaWaktu
} from './pemakaian'

/** Satu meter kuota: label, persen, batang berwarna, dan sisa waktu sampai reset. */
function Meter({
  nama,
  j,
  status
}: {
  nama: string
  j: JendelaKuota
  status: string
}): JSX.Element {
  const level = levelKuota(j.persen, status)
  const sisa = sisaWaktu(j.reset)
  const reset = labelReset(j.reset)
  return (
    <div className="kuota-meter">
      <div className="kuota-baris">
        <span>Kuota Claude · {nama}</span>
        <b>{j.persen}%</b>
      </div>
      <div
        className="kuota-batang"
        role="progressbar"
        aria-valuenow={j.persen}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i className={level} style={{ width: `${j.persen}%` }} />
      </div>
      {(reset || sisa) && (
        <div className="kuota-baris kuota-redup">
          <span>{[reset, sisa && `(${sisa})`].filter(Boolean).join(' ')}</span>
        </div>
      )}
    </div>
  )
}

/**
 * Chip kuota di pojok kanan atas (T-051). Hanya baca: klik membuka rincian kuota Claude dan
 * biaya/token hari ini. Tidak tampil sebelum ada event kuota (belum pernah memakai Claude).
 */
export function ChipKuota({ ringkas }: { ringkas: RingkasPemakaian | null }): JSX.Element | null {
  const [buka, setBuka] = useState(false)
  const el = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!buka) return
    const tekan = (e: PointerEvent): void => {
      if (!el.current?.contains(e.target as Node)) setBuka(false)
    }
    const kunci = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setBuka(false)
    }
    document.addEventListener('pointerdown', tekan, true)
    window.addEventListener('keydown', kunci)
    return () => {
      document.removeEventListener('pointerdown', tekan, true)
      window.removeEventListener('keydown', kunci)
    }
  }, [buka])

  const kuota = ringkas?.kuota
  if (!ringkas || !kuota) return null
  const utama = jendelaUtama(kuota)
  if (!utama) return null
  const level = levelKuota(utama.j.persen, kuota.status)
  const judul =
    level === 'habis'
      ? `Kuota habis${utama.j.reset ? ` · ${labelReset(utama.j.reset)}` : ''}`
      : `Kuota ${utama.nama} · ${utama.j.persen}%`

  return (
    <div className="kuota" ref={el}>
      <button
        type="button"
        className={`kuota-chip ${level}`}
        aria-expanded={buka}
        aria-label={`${judul}. Lihat pemakaian dan kuota`}
        title={judul}
        onClick={() => setBuka((b) => !b)}
      >
        <Ikon nama="denyut" />
        <b>{level === 'habis' ? 'Habis' : `${utama.j.persen}%`}</b>
        <span className="kuota-bar">
          <i style={{ width: `${Math.min(100, utama.j.persen)}%` }} />
        </span>
      </button>
      {buka && (
        <div className="kuota-pop" role="dialog" aria-label="Pemakaian">
          <header>
            <b>Pemakaian</b>
            <span className="kan-mini">hari ini</span>
          </header>
          {kuota.limaJam && <Meter nama="5 jam" j={kuota.limaJam} status={kuota.status} />}
          {kuota.tujuhHari && <Meter nama="7 hari" j={kuota.tujuhHari} status={kuota.status} />}
          <table className="kuota-rinci">
            <tbody>
              <tr>
                <td>Biaya Claude hari ini</td>
                <td>{formatUsd(ringkas.hariIni.biayaClaude)}</td>
              </tr>
              <tr>
                <td>Biaya Claude 7 hari</td>
                <td>{formatUsd(ringkas.tujuhHari.biayaClaude)}</td>
              </tr>
              <tr>
                <td>Token provider custom hari ini</td>
                <td>{formatToken(ringkas.hariIni.tokenCustom)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
