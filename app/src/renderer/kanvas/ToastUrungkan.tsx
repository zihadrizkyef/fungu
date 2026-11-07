import { useEffect, type JSX } from 'react'

export interface IsiToast {
  teks: string
  /** Kalau ada, tombol "Urungkan" muncul dan menjalankan ini saat diklik. */
  urungkan?: () => void
  /** Tombol aksi lain, mis. "Ganti nama" setelah judul otomatis datang (T-098). */
  aksi?: { label: string; jalankan: () => void }
}

const DURASI_MS = 6000

/** Pemberitahuan singkat di bawah kanvas, dengan tombol "Urungkan" bila aksinya bisa dibatalkan. */
export function ToastUrungkan({
  isi,
  onTutup
}: {
  isi: IsiToast
  onTutup: () => void
}): JSX.Element {
  useEffect(() => {
    const t = setTimeout(onTutup, DURASI_MS)
    return () => clearTimeout(t)
  }, [isi, onTutup])

  return (
    <div className="kan-toast" role="status">
      <span>{isi.teks}</span>
      {isi.urungkan && (
        <button
          type="button"
          onClick={() => {
            isi.urungkan?.()
            onTutup()
          }}
        >
          Urungkan
        </button>
      )}
      {isi.aksi && (
        <button
          type="button"
          onClick={() => {
            isi.aksi?.jalankan()
            onTutup()
          }}
        >
          {isi.aksi.label}
        </button>
      )}
    </div>
  )
}
