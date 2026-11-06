import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import type { Node, RingkasPemakaian } from '@shared/tipe'
import { bacaTema, simpanTema, terapkanTema } from '../tema/pasang-tema'
import type { Tema } from '../tema/tema'
import { ChipKuota } from './ChipKuota'
import { Ikon } from './ikon'
import { jumlahAktif, type Saringan } from './saringan'
import './bar-atas.css'

interface Props {
  /** Grup yang sedang dimasuki, dari akar ke dalam (kosong = "Semua"). */
  jejak: Node[]
  onMasuk: (id: number | null) => void
  saring: Saringan
  onSaring: (baru: Saringan) => void
  /** Jumlah chat `butuh_kamu` yang belum diarsip. */
  butuhKamu: number
  onCari: () => void
  /** Ada node yang posisinya pernah digeser? */
  adaGeser: boolean
  onRapikan: () => void
  pemakaian: RingkasPemakaian | null
  onSumberAi: () => void
}

type Terbuka = 'tampilan' | 'atur' | null

/** Tombol + popover; ditutup oleh klik di luar atau Esc (diurus `BarAtas`). */
function Dropdown({
  tombol,
  buka,
  nama,
  onToggle,
  lebar,
  children
}: {
  tombol: ReactNode
  buka: boolean
  nama: string
  onToggle: () => void
  lebar?: number
  children: ReactNode
}): JSX.Element {
  return (
    <div className={`kan-dd${buka ? ' buka' : ''}`}>
      {tombol && (
        <button
          type="button"
          className={`kan-ibtn${nama === 'Pengaturan' ? ' kotak' : ''}`}
          aria-expanded={buka}
          aria-haspopup="true"
          aria-label={nama === 'Pengaturan' ? nama : undefined}
          title={nama === 'Pengaturan' ? nama : undefined}
          onClick={onToggle}
        >
          {tombol}
        </button>
      )}
      <div
        className={`kan-pop${buka ? ' buka' : ''}`}
        style={lebar ? { width: lebar } : undefined}
        role="menu"
        aria-label={nama}
        aria-hidden={!buka}
        inert={!buka}
      >
        {children}
      </div>
    </div>
  )
}

/** Satu baris saklar di popover Tampilan. */
function Saklar({
  nyala,
  judul,
  info,
  onUbah
}: {
  nyala: boolean
  judul: string
  info: string
  onUbah: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      className="kan-baris-menu"
      role="menuitemcheckbox"
      aria-checked={nyala}
      onClick={onUbah}
    >
      <span className="t">
        {judul}
        <small>{info}</small>
      </span>
      <i className="kan-saklar" />
    </button>
  )
}

const LABEL_PENANDA: Record<keyof Saringan, string> = {
  fokus: '⭐ Fokus hari ini',
  beres: '✓ Beres ikut tampil',
  perlu: '🙋 Hanya yang butuh kamu'
}

/**
 * Bar atas kanvas (T-089): lokasi · cari · butuh kamu · kuota · Tampilan · Pengaturan.
 * Saringan yang aktif muncul sebagai penanda di bawah bar supaya jelas kenapa node pudar/hilang.
 */
export function BarAtas({
  jejak,
  onMasuk,
  saring,
  onSaring,
  butuhKamu,
  onCari,
  adaGeser,
  onRapikan,
  pemakaian,
  onSumberAi
}: Props): JSX.Element {
  const [terbuka, setTerbuka] = useState<Terbuka>(null)
  const [tema, setTema] = useState<Tema>(() => bacaTema())
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    terapkanTema(tema)
    simpanTema(tema)
  }, [tema])

  useEffect(() => {
    if (!terbuka) return
    const tekan = (e: PointerEvent): void => {
      if (!(e.target as Element).closest('.kan-dd.buka')) setTerbuka(null)
    }
    const kunci = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setTerbuka(null)
    }
    document.addEventListener('pointerdown', tekan, true)
    window.addEventListener('keydown', kunci)
    return () => {
      document.removeEventListener('pointerdown', tekan, true)
      window.removeEventListener('keydown', kunci)
    }
  }, [terbuka])

  const ganti = (k: Terbuka): void => setTerbuka((t) => (t === k ? null : k))
  const ubah = (k: keyof Saringan): void => onSaring({ ...saring, [k]: !saring[k] })
  const nAktif = jumlahAktif(saring)
  const penanda = (Object.keys(LABEL_PENANDA) as (keyof Saringan)[]).filter((k) => saring[k])
  const ujung = jejak[jejak.length - 1]

  return (
    <>
      <div className="kan-bar" ref={bar}>
        <nav className="kan-ctl kan-crumbs" aria-label="Lokasi">
          <button type="button" onClick={() => onMasuk(null)} disabled={jejak.length === 0}>
            🍄<span className="nm"> Semua</span>
          </button>
          {jejak.map((n) => (
            <span key={n.id}>
              <span className="kan-crumb-pisah">›</span>
              <button type="button" disabled={n === ujung} onClick={() => onMasuk(n.id)}>
                {n.ikon ?? '📁'} {n.nama}
              </button>
            </span>
          ))}
        </nav>

        <button
          type="button"
          className="kan-ctl kan-cari-bar"
          onClick={onCari}
          aria-label="Cari"
          title="Cari grup, chat, dan isi percakapan"
        >
          <Ikon nama="cari" />
          <span>Cari grup, chat, isi percakapan…</span>
          <kbd>Ctrl K</kbd>
        </button>

        <div className="kan-ctl kan-kanan">
          <button
            type="button"
            className={`kan-ibtn kan-butuh${butuhKamu ? ' ada' : ''}${saring.perlu ? ' aktif' : ''}`}
            aria-pressed={saring.perlu}
            disabled={!butuhKamu && !saring.perlu}
            title={
              butuhKamu ? 'Tampilkan hanya chat yang butuh kamu' : 'Tidak ada chat yang butuh kamu'
            }
            onClick={() => ubah('perlu')}
          >
            <Ikon nama="bel" />
            <span className="lbl">Butuh kamu</span>
            {butuhKamu > 0 && (
              <span className="kan-lencana">{butuhKamu.toLocaleString('id-ID')}</span>
            )}
          </button>

          <ChipKuota ringkas={pemakaian} />

          <Dropdown
            nama="Tampilan"
            buka={terbuka === 'tampilan'}
            onToggle={() => ganti('tampilan')}
            tombol={
              <>
                <Ikon nama="tampilan" />
                <span className="lbl">Tampilan</span>
                {nAktif > 0 && <span className="kan-lencana">{nAktif}</span>}
              </>
            }
          >
            <h4>Tampilkan</h4>
            <Saklar
              nyala={saring.fokus}
              judul="⭐ Fokus hari ini"
              info="Hanya cabang yang ditandai bintang"
              onUbah={() => ubah('fokus')}
            />
            <Saklar
              nyala={saring.beres}
              judul="✓ Yang sudah beres"
              info="Chat beres ikut digambar"
              onUbah={() => ubah('beres')}
            />
            <div className="kan-pisah" />
            <h4>Posisi</h4>
            <button
              type="button"
              className="kan-baris-menu"
              role="menuitem"
              disabled={!adaGeser}
              onClick={() => {
                onRapikan()
                setTerbuka(null)
              }}
            >
              <Ikon nama="ulang" />
              <span className="t">
                Rapikan posisi
                <small>
                  {adaGeser
                    ? 'Kembalikan node yang digeser ke tata letak'
                    : 'Belum ada node yang digeser'}
                </small>
              </span>
            </button>
          </Dropdown>

          <Dropdown
            nama="Pengaturan"
            buka={terbuka === 'atur'}
            onToggle={() => ganti('atur')}
            lebar={244}
            tombol={<Ikon nama="roda" />}
          >
            <button
              type="button"
              className="kan-baris-menu"
              role="menuitem"
              onClick={() => {
                setTerbuka(null)
                onSumberAi()
              }}
            >
              <Ikon nama="sumber" />
              <span className="t">
                Sumber AI
                <small>Provider, model, dan kunci</small>
              </span>
            </button>
            <div className="kan-pisah" />
            <h4>Tema</h4>
            <div className="kan-seg" role="group" aria-label="Tema">
              <button
                type="button"
                aria-pressed={tema === 'terang'}
                onClick={() => setTema('terang')}
              >
                ☀️ Terang
              </button>
              <button
                type="button"
                aria-pressed={tema === 'gelap'}
                onClick={() => setTema('gelap')}
              >
                🌙 Gelap
              </button>
            </div>
          </Dropdown>
        </div>
      </div>

      {penanda.length > 0 && (
        <div className="kan-ctl kan-penanda" aria-label="Saringan aktif">
          {penanda.map((k) => (
            <span key={k} className="kan-tag">
              {LABEL_PENANDA[k]}
              <button
                type="button"
                aria-label={`Matikan: ${LABEL_PENANDA[k]}`}
                onClick={() => ubah(k)}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
    </>
  )
}
