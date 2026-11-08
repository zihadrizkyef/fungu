import { useEffect, useRef, useState, type JSX } from 'react'
import './login-claude.css'

type Keadaan = 'galat' | 'menunggu' | 'berhasil' | 'gagal'

const JUDUL: Record<Keadaan, string> = {
  galat: 'Perlu login Claude',
  menunggu: 'Menunggu login di browser',
  berhasil: 'Sudah login',
  gagal: 'Login belum selesai'
}

/**
 * Kartu satu baris saat CLI menolak token Claude (T-108, mockup `Fungu Galat Login Claude.html`).
 * Tombol Login menjalankan `claude auth login` resmi lewat main (K-03): Fungu tidak melihat token.
 * Kartu lama (sudah ada pesan setelahnya) tampil sebagai teks redup tanpa tombol.
 */
export function KartuLoginClaude({
  nodeId,
  pesan,
  aktif,
  pesanTerakhir,
  onKirimUlang
}: {
  nodeId: number
  /** Teks asli galat dari CLI, tampil di "Detail". */
  pesan: string
  /** Hanya kartu terbaru yang punya tombol. */
  aktif: boolean
  /** Pesan user terakhir (yang belum terjawab); kosong = tidak ada tombol kirim ulang. */
  pesanTerakhir: string | null
  onKirimUlang: (teks: string) => void
}): JSX.Element | null {
  const [keadaan, setKeadaan] = useState<Keadaan>('galat')
  const [detail, setDetail] = useState(false)
  const [kabar, setKabar] = useState<string | null>(null)
  const [tertutup, setTertutup] = useState(false)
  const hidup = useRef(true)
  useEffect(
    () => () => {
      hidup.current = false
    },
    []
  )
  useEffect(() => {
    if (kabar === null) return
    const t = window.setTimeout(() => setKabar(null), 1600)
    return () => window.clearTimeout(t)
  }, [kabar])

  if (tertutup) return null
  if (!aktif) return <div className="chat-login-lama">{JUDUL.galat}</div>

  const login = (): void => {
    setKeadaan('menunggu')
    window.fungu.loginClaude
      .mulai(nodeId)
      .then((hasil) => {
        if (!hidup.current) return
        setKeadaan(hasil === 'berhasil' ? 'berhasil' : hasil === 'batal' ? 'galat' : 'gagal')
      })
      .catch(() => hidup.current && setKeadaan('gagal'))
  }
  const salinTautan = (): void => {
    void window.fungu.loginClaude
      .salinTautan()
      .then((ada) => setKabar(ada ? 'Tautan tersalin' : 'Tautan belum tersedia'))
  }

  return (
    <div className="chat-login" data-k={keadaan} role="status" aria-live="polite">
      <div className="chat-login-baris" key={keadaan}>
        <i className="chat-login-titik" />
        <span className="chat-login-judul">{kabar ?? JUDUL[keadaan]}</span>
        <span className="chat-login-aksi">
          {keadaan === 'galat' && (
            <>
              <button
                type="button"
                className="chat-login-teks"
                onClick={() => setDetail((d) => !d)}
              >
                Detail
              </button>
              <button type="button" className="chat-login-utama" onClick={login}>
                Login
              </button>
            </>
          )}
          {keadaan === 'menunggu' && (
            <>
              <button type="button" className="chat-login-teks" onClick={salinTautan}>
                Salin tautan
              </button>
              <button
                type="button"
                className="chat-login-teks"
                onClick={() => void window.fungu.loginClaude.batal()}
              >
                Batal
              </button>
            </>
          )}
          {keadaan === 'berhasil' && (
            <>
              <button type="button" className="chat-login-teks" onClick={() => setTertutup(true)}>
                Tutup
              </button>
              {pesanTerakhir !== null && (
                <button
                  type="button"
                  className="chat-login-utama"
                  onClick={() => onKirimUlang(pesanTerakhir)}
                >
                  Kirim ulang
                </button>
              )}
            </>
          )}
          {keadaan === 'gagal' && (
            <button type="button" className="chat-login-utama" onClick={login}>
              Coba lagi
            </button>
          )}
        </span>
      </div>
      {keadaan === 'galat' && detail && <div className="chat-login-detail">{pesan}</div>}
    </div>
  )
}
