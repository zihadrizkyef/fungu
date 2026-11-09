import { useEffect, useState, type JSX } from 'react'
import type { AturanIzinTampil } from '@shared/izin-aturan'

/**
 * Dialog kelola aturan izin satu folder kerja (T-137, C03): daftar aturan yang membuat
 * permintaan izin dijawab otomatis, tambah manual, dan hapus. Dibuka dari tautan kecil
 * di kartu izin — bukan halaman pengaturan (pengaturan umum itu T-155).
 */
export function DialogAturanIzin({
  folder,
  onTutup
}: {
  folder: string
  onTutup: () => void
}): JSX.Element {
  const [aturan, setAturan] = useState<AturanIzinTampil[] | null>(null)
  const [alat, setAlat] = useState('')
  const [pola, setPola] = useState('')
  const [galat, setGalat] = useState<string | null>(null)

  useEffect(() => {
    window.fungu.izin
      .aturan(folder)
      .then(setAturan)
      .catch((err: unknown) => setGalat(err instanceof Error ? err.message : String(err)))
  }, [folder])

  const tambah = (): void => {
    if (alat.trim() === '' || pola.trim() === '') return
    window.fungu.izin
      .aturanTambah(folder, alat.trim(), pola.trim())
      .then((baru) => {
        setAturan((lama) => {
          const sisa = (lama ?? []).filter((a) => a.id !== baru.id)
          return [...sisa, baru].sort((a, b) => a.id - b.id)
        })
        setAlat('')
        setPola('')
      })
      .catch((err: unknown) => setGalat(err instanceof Error ? err.message : String(err)))
  }

  const hapus = (id: number): void => {
    setAturan((lama) => (lama ?? []).filter((a) => a.id !== id))
    window.fungu.izin.aturanHapus(id).catch((err: unknown) => {
      setGalat(err instanceof Error ? err.message : String(err))
      // Gagal hapus: muat ulang supaya daftarnya jujur lagi.
      window.fungu.izin
        .aturan(folder)
        .then(setAturan)
        .catch(() => {})
    })
  }

  // Esc menutup dialog (bukan menghentikan agent).
  useEffect(() => {
    const saatKunci = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onTutup()
      }
    }
    window.addEventListener('keydown', saatKunci, true)
    return () => window.removeEventListener('keydown', saatKunci, true)
  }, [onTutup])

  return (
    <div
      className="izin-aturan-tirai"
      onClick={(e) => {
        if (e.target === e.currentTarget) onTutup()
      }}
      role="presentation"
    >
      <div className="izin-aturan-dialog" role="dialog" aria-modal="true" aria-label="Aturan izin proyek">
        <div className="izin-aturan-atas">
          <b>Aturan izin proyek</b>
          <button type="button" className="tb" onClick={onTutup}>
            ✕
          </button>
        </div>
        <div className="izin-aturan-isi">
          <div className="izin-aturan-folder">
            Berlaku untuk folder kerja: <code>{folder}</code> — permintaan yang cocok dijawab
            otomatis, tidak ditanya lagi.
          </div>
          {aturan === null && <div className="izin-aturan-kosong">Memuat aturan…</div>}
          {aturan !== null && aturan.length === 0 && (
            <div className="izin-aturan-kosong">
              Belum ada aturan. Pilih "Selalu izinkan untuk proyek ini" di kartu izin, atau
              tambahkan manual di bawah.
            </div>
          )}
          {aturan !== null &&
            aturan.map((a) => (
              <div key={a.id} className="izin-aturan-baris">
                <span className="alat">{a.alat}</span>
                <code>{a.pola}</code>
                <button
                  type="button"
                  className="hapus"
                  aria-label={`Hapus aturan ${a.alat} ${a.pola}`}
                  onClick={() => hapus(a.id)}
                >
                  ✕
                </button>
              </div>
            ))}
        </div>
        <div className="izin-aturan-tambah">
          <input
            type="text"
            value={alat}
            placeholder="Alat, mis. Bash"
            aria-label="Nama alat"
            onChange={(e) => setAlat(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') tambah()
            }}
          />
          <input
            type="text"
            value={pola}
            placeholder="Pola perintah, mis. npm test *"
            aria-label="Pola perintah"
            onChange={(e) => setPola(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') tambah()
            }}
          />
          <button
            type="button"
            className="tb utama"
            disabled={alat.trim() === '' || pola.trim() === ''}
            onClick={tambah}
          >
            Tambah
          </button>
        </div>
        <div className="izin-aturan-kaki">
          <span>
            Pola memakai <code>*</code> sebagai wildcard dan tidak peka huruf besar-kecil.
          </span>
          {galat !== null && <span className="izin-aturan-galat">{galat}</span>}
        </div>
      </div>
    </div>
  )
}
