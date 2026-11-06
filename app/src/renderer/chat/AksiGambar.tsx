import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import { namaBerkasGambar, type GambarJawaban } from './galeri-gambar'
import { pesanGalatBerkas, type InfoBerkasChat } from './berkas-chat'

/** Lama kabar singkat ("Tersimpan") tampil di bawah ikon (ms). */
const LAMA_KABAR = 2200

/**
 * Dua ikon kecil di pojok kanan atas gambar: Unduh dan Tampilkan di Explorer (T-086).
 * Muncul saat kursor di atas gambar atau tombolnya difokus, jadi tidak perlu membuka
 * pratinjau dulu. Klik ikon tidak ikut membuka pratinjau (induknya bukan tombol, ikon
 * saudara dari tombol gambar). Explorer hanya untuk gambar berkas di folder kerja;
 * gambar `data:` tidak punya berkas, jadi ikonnya tidak ada.
 */
export function AksiGambar({
  gambar,
  nomor = 1,
  berkas,
  kecil = false
}: {
  gambar: GambarJawaban
  /** Urutan gambar di galeri (1-based), dipakai untuk nama berkas unduhan. */
  nomor?: number
  berkas: InfoBerkasChat | undefined
  kecil?: boolean
}): JSX.Element {
  const [sibuk, setSibuk] = useState(false)
  const [kabar, setKabar] = useState<{ teks: string; galat: boolean } | null>(null)

  useEffect(() => {
    if (kabar === null) return
    const t = window.setTimeout(() => setKabar(null), LAMA_KABAR)
    return () => window.clearTimeout(t)
  }, [kabar])

  if (berkas === undefined) return <></>
  const bisaExplorer = gambar.jenis === 'berkas' && gambar.alasan === null

  const unduh = (): void => {
    setSibuk(true)
    void window.fungu.berkas
      .unduhGambar({
        node_id: berkas.nodeId,
        sumber: gambar.sumber,
        nama: namaBerkasGambar(gambar, new Date(), nomor)
      })
      .then((hasil) => {
        if (hasil.cara === 'tersimpan') setKabar({ teks: '✓ Tersimpan', galat: false })
        else if (hasil.cara === 'gagal') setKabar({ teks: hasil.pesan, galat: true })
      })
      .catch((err: unknown) => setKabar({ teks: pesanGalatBerkas(err), galat: true }))
      .finally(() => setSibuk(false))
  }

  const keExplorer = (): void => {
    void window.fungu.berkas
      .buka({
        node_id: berkas.nodeId,
        path: gambar.sumber,
        baris: null,
        mode: 'explorer',
        editor: null
      })
      .catch((err: unknown) => setKabar({ teks: pesanGalatBerkas(err), galat: true }))
  }

  return (
    <div className={`chat-gambar-aksi${kecil ? ' kecil' : ''}`}>
      <button
        type="button"
        className="chat-gambar-ikon"
        title="Unduh gambar"
        aria-label="Unduh gambar"
        disabled={sibuk}
        onClick={unduh}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
        </svg>
      </button>
      {bisaExplorer && (
        <button
          type="button"
          className="chat-gambar-ikon"
          title="Tampilkan di Explorer"
          aria-label="Tampilkan di Explorer"
          onClick={keExplorer}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
        </button>
      )}
      {kabar !== null && (
        <span className={`chat-gambar-kabar${kabar.galat ? ' galat' : ''}`} role="status">
          {kabar.teks}
        </span>
      )}
    </div>
  )
}
