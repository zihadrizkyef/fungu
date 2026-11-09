/**
 * Kartu checkpoint berkas (B21/B22, opsi A mockup "Fungu Checkpoint Berkas.html"):
 * ringkasan berkas yang berubah di satu giliran, dengan tombol ↩ Urungkan untuk
 * giliran terakhir saat agent tidak sedang jalan.
 */
import { useState, type JSX } from 'react'
import { jalurTampil, type RingkasanGiliran } from './checkpoint'

export function KartuCheckpoint({
  ringkasan,
  bisaUrungkan,
  sedangJalan,
  onUrungkan
}: {
  ringkasan: RingkasanGiliran
  /** Hanya giliran terakhir yang punya snapshot untuk diurungkan. */
  bisaUrungkan: boolean
  /** Agent sedang jalan: tombol dimatikan supaya tidak mengembalikan berkas di tengah giliran. */
  sedangJalan: boolean
  onUrungkan: () => Promise<void>
}): JSX.Element {
  const [konfirmasi, setKonfirmasi] = useState(false)
  const [sedangUrungkan, setSedangUrungkan] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)
  const bisa = bisaUrungkan && !sedangJalan && !sedangUrungkan

  const urungkan = async (): Promise<void> => {
    setKonfirmasi(false)
    setSedangUrungkan(true)
    setGalat(null)
    try {
      await onUrungkan()
    } catch (e) {
      setGalat(e instanceof Error ? e.message : String(e))
    } finally {
      setSedangUrungkan(false)
    }
  }

  return (
    <div className="chat-cp">
      <details className="chat-cp-kartu">
        <summary>
          <span className="chat-cp-ikon" aria-hidden="true">
            🗂
          </span>
          <span className="chat-cp-judul">
            {ringkasan.berkas.length} berkas berubah ·{' '}
            <b className="chat-tambah">+{ringkasan.totalTambah}</b>{' '}
            <b className="chat-buang">−{ringkasan.totalBuang}</b>
            {bisaUrungkan && <small>{sedangJalan ? 'giliran ini sedang jalan' : 'giliran terakhir — bisa diurungkan'}</small>}
          </span>
          <span className="chev" aria-hidden="true">
            ▶
          </span>
        </summary>
        <div className="chat-cp-daftar">
          {ringkasan.berkas.map((b) => {
            const t = jalurTampil(b.jalur)
            return (
              <div key={b.jalur} className="chat-cp-berkas" title={b.jalur}>
                <span className={`chat-cp-lencana ${b.status}`}>{b.status}</span>
                <span className="chat-cp-jalur">
                  {t.depan !== '' && <span className="redup">{t.depan}</span>}
                  <b>{t.belakang}</b>
                </span>
                <span className="chat-cp-stat">
                  {b.tambah > 0 && <b className="chat-tambah">+{b.tambah}</b>}
                  {b.buang > 0 && <b className="chat-buang">−{b.buang}</b>}
                </span>
              </div>
            )
          })}
        </div>
        {bisaUrungkan && (
          <div className="chat-cp-aksi">
            <span className="chat-cp-ket">Kembalikan isi berkas seperti sebelum giliran ini.</span>
            <button
              type="button"
              className="chat-cp-urungkan"
              disabled={!bisa}
              onClick={() => setKonfirmasi(true)}
              title={sedangJalan ? 'Tunggu giliran ini selesai dulu' : 'Urungkan perubahan giliran ini'}
            >
              ↩ {sedangUrungkan ? 'Mengembalikan…' : 'Urungkan giliran ini'}
            </button>
          </div>
        )}
        {galat !== null && <div className="chat-cp-galat">{galat}</div>}
      </details>

      {konfirmasi && (
        <div
          className="chat-cp-lapis"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi urungkan giliran"
          onClick={(e) => {
            if (e.target === e.currentTarget) setKonfirmasi(false)
          }}
        >
          <div className="chat-cp-dialog">
            <h3>Urungkan giliran ini?</h3>
            <p>
              Isi {ringkasan.berkas.length} berkas dikembalikan seperti sebelum giliran dimulai.
              Perubahan di giliran sebelumnya tidak tersentuh.
            </p>
            <div className="chat-cp-dialog-daftar">
              {ringkasan.berkas.map((b) => (
                <div key={b.jalur}>
                  {b.status} {b.jalur}
                </div>
              ))}
            </div>
            <p className="chat-cp-dialog-catat">
              Berkas baru buatan agent tidak ikut terhapus, dan perubahan lewat perintah shell
              (Bash) tidak dilacak.
            </p>
            <div className="chat-cp-dialog-tombol">
              <button type="button" onClick={() => setKonfirmasi(false)}>
                Batal
              </button>
              <button type="button" className="yakin" onClick={() => void urungkan()}>
                Ya, urungkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
