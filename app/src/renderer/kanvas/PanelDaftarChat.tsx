import { useCallback, useEffect, useRef, useState, type JSX } from 'react'
import { CHAT_PER_HALAMAN } from '@shared/konstanta'
import type { BarisDaftarChat, HalamanDaftarChat, Node, TabDaftarChat } from '@shared/tipe'
import { catatanTab, gabungHalaman, infoBaris, sisaBaris, teksKosong } from './daftar-chat'
import { LABEL_STATUS, WARNA_STATUS } from './pohon'

interface Props {
  grup: Node
  /** Nama grup induk, dari akar sampai induk langsung (untuk jalur kecil di judul). */
  jalurGrup: string
  tabAwal: TabDaftarChat
  onTutup: () => void
}

const JEDA_SARING_MS = 250

/** Panel samping "Semua chat di grup": tab Aktif/Beres/Arsip, saring nama, dimuat 30 per halaman (K-16). */
export function PanelDaftarChat({ grup, jalurGrup, tabAwal, onTutup }: Props): JSX.Element {
  const [tab, setTab] = useState<TabDaftarChat>(tabAwal)
  const [teks, setTeks] = useState('')
  const [saring, setSaring] = useState('')
  const [baris, setBaris] = useState<BarisDaftarChat[]>([])
  const [info, setInfo] = useState<Pick<HalamanDaftarChat, 'total' | 'hitung' | 'halaman'> | null>(
    null
  )
  const [memuat, setMemuat] = useState(false)
  const [gagal, setGagal] = useState(false)
  /** Nomor permintaan terbaru; jawaban yang sudah usang diabaikan. */
  const nomor = useRef(0)

  // Saringan teks ditunda sebentar supaya tidak menanyai DB di tiap ketukan.
  useEffect(() => {
    const t = setTimeout(() => setSaring(teks.trim()), JEDA_SARING_MS)
    return () => clearTimeout(t)
  }, [teks])

  const muat = useCallback(
    async (halaman: number): Promise<void> => {
      const id = ++nomor.current
      setMemuat(true)
      setGagal(false)
      try {
        const h = await window.fungu.node.daftarChat({ grup_id: grup.id, tab, saring, halaman })
        if (id !== nomor.current) return
        setBaris((lama) => (halaman === 1 ? h.baris : gabungHalaman(lama, h.baris)))
        setInfo({ total: h.total, hitung: h.hitung, halaman: h.halaman })
      } catch {
        if (id === nomor.current) setGagal(true)
      } finally {
        if (id === nomor.current) setMemuat(false)
      }
    },
    [grup.id, tab, saring]
  )

  // Tab atau saringan berganti: mulai lagi dari halaman 1.
  useEffect(() => {
    void muat(1)
  }, [muat])

  useEffect(() => {
    const saatKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onTutup()
    }
    window.addEventListener('keydown', saatKey)
    return () => window.removeEventListener('keydown', saatKey)
  }, [onTutup])

  const sekarang = Date.now()
  const hitung = info?.hitung
  const sisa = info ? sisaBaris(info.total, baris.length) : 0
  const tombolTab = (k: TabDaftarChat, label: string, n: number | undefined): JSX.Element => (
    <button
      key={k}
      type="button"
      className={`kan-tab${tab === k ? ' aktif' : ''}`}
      onClick={() => setTab(k)}
    >
      {label} · {(n ?? 0).toLocaleString('id-ID')}
    </button>
  )

  return (
    <div className="kan-panel-isi">
      <div className="kan-panel-kepala">
        <div className="kan-panel-judul">
          <span>{grup.ikon ?? '📁'}</span>
          <b>Semua chat di {grup.nama}</b>
          <button type="button" className="kan-x" onClick={onTutup} title="Tutup (Esc)">
            ✕
          </button>
        </div>
        {jalurGrup && <div className="kan-panel-jalur">{jalurGrup}</div>}
      </div>
      <div className="kan-tabs">
        {tombolTab('aktif', 'Aktif', hitung?.aktif)}
        {tombolTab('beres', '✓ Beres', hitung?.beres)}
        {tombolTab('arsip', '🗄️ Arsip', hitung?.arsip)}
      </div>
      <input
        className="kan-saring"
        placeholder="Saring di grup ini…"
        value={teks}
        autoComplete="off"
        onChange={(e) => setTeks(e.target.value)}
      />
      <div className="kan-catatan">{catatanTab(tab)}</div>
      <div className="kan-baris-daftar">
        {baris.map((b) => (
          <div key={b.node_id} className="kan-baris">
            <span className="kan-baris-nama">
              <span>💬</span>
              <span className="kan-nama">{b.nama}</span>
              {b.status !== 'beres' && (
                <span className="kan-pill" style={{ ['--c' as string]: WARNA_STATUS[b.status] }}>
                  {LABEL_STATUS[b.status]}
                </span>
              )}
            </span>
            <span className="kan-baris-info">{infoBaris(b, tab, sekarang)}</span>
          </div>
        ))}
        {gagal && <div className="kan-kosong-daftar">Gagal memuat daftar. Coba lagi nanti.</div>}
        {!gagal && !memuat && info && baris.length === 0 && (
          <div className="kan-kosong-daftar">{teksKosong(tab, saring !== '')}</div>
        )}
        {sisa > 0 && (
          <button
            type="button"
            className="kan-muat"
            disabled={memuat}
            onClick={() => void muat((info?.halaman ?? 1) + 1)}
          >
            Muat {Math.min(CHAT_PER_HALAMAN, sisa)} lagi · sisa {sisa.toLocaleString('id-ID')}
          </button>
        )}
      </div>
    </div>
  )
}
