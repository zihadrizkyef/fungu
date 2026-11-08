import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import type { PerintahClaude } from '@shared/tipe'
import { LABEL_GRUP, pecahJalur, sorotKueri, type JenisPemicu } from './pemicu'

interface Props {
  jenis: JenisPemicu
  kueri: string
  perintah: PerintahClaude[]
  berkas: string[]
  /** Daftar sedang diminta ke main (belum ada jawaban pertama). */
  memuat: boolean
  /** Alasan menu kosong yang bukan "tidak cocok", mis. chat belum punya folder kerja. */
  catatan: string | null
  pilih: number
  onPilih: (i: number) => void
  onSorot: (i: number) => void
}

function Sorot({ teks, kueri }: { teks: string; kueri: string }): JSX.Element {
  const [a, b, c] = sorotKueri(teks, kueri)
  return (
    <>
      {a}
      {b !== '' && <mark>{b}</mark>}
      {c}
    </>
  )
}

/** Menu mengambang di atas kotak tulis untuk `/` (perintah, skill, plugin) dan `@` (berkas). */
export function MenuPemicu({
  jenis,
  kueri,
  perintah,
  berkas,
  memuat,
  catatan,
  pilih,
  onPilih,
  onSorot
}: Props): JSX.Element {
  const jumlah = jenis === '/' ? perintah.length : berkas.length
  const terpilih = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    terpilih.current?.scrollIntoView({ block: 'nearest' })
  }, [pilih, jumlah])

  let grupAktif = ''
  return (
    <div className="chat-pemicu" role="listbox" aria-label={jenis === '/' ? 'Perintah' : 'Berkas'}>
      <div className="chat-pemicu-judul">
        <span>{jenis === '/' ? 'Perintah, skill, plugin' : 'Berkas di folder kerja'}</span>
        <span className="chat-pemicu-sp" />
        {jumlah > 0 && <span>{jumlah} hasil</span>}
      </div>
      <div className="chat-pemicu-daftar">
        {jumlah === 0 && (
          <div className="chat-pemicu-kosong">
            {memuat
              ? 'Memuat daftar ...'
              : (catatan ??
                (kueri === ''
                  ? 'Belum ada yang bisa dipilih.'
                  : `Tidak ada yang cocok dengan “${kueri}”.`))}
          </div>
        )}
        {jenis === '/' &&
          perintah.map((p, i) => {
            const kepala = p.grup !== grupAktif
            grupAktif = p.grup
            return (
              <div key={p.nama}>
                {kepala && <div className="chat-pemicu-grup">{LABEL_GRUP[p.grup]}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === pilih}
                  ref={i === pilih ? terpilih : undefined}
                  className="chat-pemicu-butir"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    onPilih(i)
                  }}
                  onMouseMove={() => i !== pilih && onSorot(i)}
                >
                  <span className="chat-pemicu-nama">
                    /<Sorot teks={p.nama} kueri={kueri} />
                  </span>
                  <span className="chat-pemicu-ket">{p.deskripsi}</span>
                  {p.asal !== '' && <span className="chat-pemicu-asal">{p.asal}</span>}
                </button>
              </div>
            )
          })}
        {jenis === '@' &&
          berkas.map((jalur, i) => {
            const { nama, folder } = pecahJalur(jalur)
            return (
              <button
                key={jalur}
                type="button"
                role="option"
                aria-selected={i === pilih}
                ref={i === pilih ? terpilih : undefined}
                className="chat-pemicu-butir"
                onMouseDown={(e) => {
                  e.preventDefault()
                  onPilih(i)
                }}
                onMouseMove={() => i !== pilih && onSorot(i)}
              >
                <span className="chat-pemicu-nama">
                  <Sorot teks={nama} kueri={kueri} />
                </span>
                <span className="chat-pemicu-jalur">{folder}</span>
              </button>
            )
          })}
      </div>
      <div className="chat-pemicu-kaki">
        <span>↑ ↓ pilih</span>
        <span>Enter / Tab masukkan</span>
        <span>Esc tutup</span>
      </div>
    </div>
  )
}
