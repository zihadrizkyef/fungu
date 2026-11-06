import type { JSX } from 'react'
import type { Kamera } from './gestur'
import { IkonKartu, type NamaIkonKartu } from './ikon-kartu'
import type { Kotak } from './tata-letak'

export type AksiPilih =
  'beres' | 'bintang' | 'pindah' | 'folder' | 'lipat' | 'arsip' | 'hapus' | 'batal'

interface Props {
  kamera: Kamera
  /** Kotak (koordinat dunia) semua node terpilih yang terlihat di kanvas. */
  kotak: readonly Kotak[]
  jumlah: number
  /** Ada grup di antara yang terpilih? Menentukan aksi "Lipat" dan "Working directory". */
  adaGrup: boolean
  /** Ada chat yang bisa ditandai beres? */
  adaChatBisaBeres: boolean
  onAksi: (aksi: AksiPilih) => void
}

const JEDA = 14

/**
 * Kotak putus-putus yang melingkupi node terpilih (Ctrl+klik), dengan bilah aksi di pojok
 * kanan atas (T-090). Digambar di ruang layar supaya bilahnya tidak ikut mengecil saat zoom-out.
 */
export function KotakPilih({
  kamera,
  kotak,
  jumlah,
  adaGrup,
  adaChatBisaBeres,
  onAksi
}: Props): JSX.Element | null {
  if (kotak.length === 0) return null
  const x1 = Math.min(...kotak.map((k) => k.x)) * kamera.k + kamera.x - JEDA
  const y1 = Math.min(...kotak.map((k) => k.y)) * kamera.k + kamera.y - JEDA
  const x2 = Math.max(...kotak.map((k) => k.x + k.w)) * kamera.k + kamera.x + JEDA
  const y2 = Math.max(...kotak.map((k) => k.y + k.h)) * kamera.k + kamera.y + JEDA

  const tombol = (
    aksi: AksiPilih,
    ikon: NamaIkonKartu,
    tip: string,
    opsi: { bahaya?: boolean; mati?: boolean } = {}
  ): JSX.Element => (
    <button
      type="button"
      className={`kan-ib${opsi.bahaya ? ' bahaya' : ''}`}
      data-tip={tip}
      aria-label={tip}
      disabled={opsi.mati}
      onClick={(e) => {
        e.stopPropagation()
        onAksi(aksi)
      }}
    >
      <IkonKartu nama={ikon} />
    </button>
  )

  return (
    <>
      <div
        className="kan-kotak-pilih"
        style={{ left: x1, top: y1, width: x2 - x1, height: y2 - y1 }}
      />
      <div
        className="kan-aksi-pilih"
        role="toolbar"
        aria-label={`${jumlah} node dipilih`}
        style={{ left: x2, top: Math.max(8, y1 - 44), transform: 'translateX(-100%)' }}
      >
        <span className="jml">{jumlah} dipilih</span>
        <span className="sep" />
        {tombol('beres', 'beres', 'Tandai beres', { mati: !adaChatBisaBeres })}
        {tombol('bintang', 'bintang', 'Bintangi (fokus hari ini)')}
        {tombol('pindah', 'pindah', 'Pindahkan ke…')}
        {tombol('folder', 'folder', 'Working directory', { mati: !adaGrup })}
        {adaGrup && tombol('lipat', 'lipat', 'Lipat grup')}
        {tombol('arsip', 'arsip', 'Arsipkan')}
        <span className="sep" />
        {tombol('hapus', 'hapus', 'Hapus…', { bahaya: true })}
        {tombol('batal', 'tutup', 'Lepas pilihan (Esc)')}
      </div>
    </>
  )
}
