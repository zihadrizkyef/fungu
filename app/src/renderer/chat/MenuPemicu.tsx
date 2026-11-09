import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import { sorotKueri, type EntriMenu, type JenisPemicu } from './pemicu'

interface Props {
  jenis: JenisPemicu
  kueri: string
  entri: EntriMenu[]
  /** Daftar sedang diminta ke main (belum ada jawaban pertama). */
  memuat: boolean
  /** Alasan menu kosong yang bukan "tidak cocok", mis. chat belum punya folder kerja. */
  catatan: string | null
  pilih: number
  onPilih: (i: number) => void
  onSorot: (i: number) => void
}

/** Judul tiap menu; `#` dan `$` punya daftar sendiri, `@` sekarang satu pintu tiga grup (A28). */
const JUDUL: Record<JenisPemicu, string> = {
  '/': 'Perintah, skill, plugin',
  $: 'Skill',
  '#': 'Chat lain',
  '@': 'Sisipkan'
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

/**
 * Menu mengambang di atas kotak tulis: `/` perintah/skill/plugin, `$` skill, `@` berkas + subagent +
 * plugin, `#` chat lain. Semua memakai satu daftar bergrup (`EntriMenu`).
 */
export function MenuPemicu({
  jenis,
  kueri,
  entri,
  memuat,
  catatan,
  pilih,
  onPilih,
  onSorot
}: Props): JSX.Element {
  const jumlah = entri.length
  const terpilih = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    terpilih.current?.scrollIntoView({ block: 'nearest' })
  }, [pilih, jumlah])

  let grupAktif = ''
  return (
    <div className="chat-pemicu" role="listbox" aria-label={JUDUL[jenis]}>
      <div className="chat-pemicu-judul">
        <span>{JUDUL[jenis]}</span>
        <span className="chat-pemicu-sp" />
        {jumlah > 0 && (
          <span>
            {jumlah} hasil
            {jenis === '#' ? ' · sisip sebagai rujukan' : ''}
          </span>
        )}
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
        {entri.map((e, i) => {
          const kepala = e.grup !== '' && e.grup !== grupAktif
          if (e.grup !== '') grupAktif = e.grup
          return (
            <div key={`${e.grup}/${e.nama}`}>
              {kepala && <div className="chat-pemicu-grup">{e.grup}</div>}
              <button
                type="button"
                role="option"
                aria-selected={i === pilih}
                ref={i === pilih ? terpilih : undefined}
                className="chat-pemicu-butir"
                onMouseDown={(ev) => {
                  ev.preventDefault()
                  onPilih(i)
                }}
                onMouseMove={() => i !== pilih && onSorot(i)}
              >
                <span className="chat-pemicu-nama">
                  <Sorot teks={e.nama} kueri={kueri} />
                </span>
                {e.ket !== '' && <span className="chat-pemicu-ket">{e.ket}</span>}
                {e.asal !== '' && <span className="chat-pemicu-asal">{e.asal}</span>}
              </button>
            </div>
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
