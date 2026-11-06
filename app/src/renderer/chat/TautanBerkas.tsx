import { useEffect, useRef, useState } from 'react'
import type { JSX, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import type { TautanBerkas as Tautan } from '@shared/berkas'
import {
  PERINTAH_EDITOR_BAWAAN,
  alasanTidakBisa,
  perintahEditorTersimpan,
  pesanGalatBerkas,
  simpanPerintahEditor,
  type InfoBerkasChat
} from './berkas-chat'

/** Lama catatan "dibuka" tampil di layar (ms). */
const LAMA_CATATAN = 2600

/**
 * Chip untuk satu path berkas di jawaban agent (T-082).
 * Klik = buka di editor pada baris yang disebut, klik kanan = tampilkan di Explorer,
 * `▾` = menu kecil (termasuk mengganti perintah editor). Path di luar folder kerja chat
 * ditandai merah dan tidak dikirim ke main.
 */
export function TautanBerkas({
  tautan,
  berkas,
  children
}: {
  tautan: Tautan
  berkas?: InfoBerkasChat | undefined
  children?: ReactNode
}): JSX.Element {
  const [menu, setMenu] = useState(false)
  const [ubah, setUbah] = useState(false)
  const [perintah, setPerintah] = useState(() => perintahEditorTersimpan())
  const [isian, setIsian] = useState(perintah)
  const [galat, setGalat] = useState<string | null>(null)
  const [catatan, setCatatan] = useState<string | null>(null)
  const [sibuk, setSibuk] = useState(false)
  const akar = useRef<HTMLSpanElement | null>(null)

  const label = children ?? tautan.path
  const alasan = alasanTidakBisa(berkas, tautan)
  /** Merah hanya kalau folder kerja ada tapi path-nya keluar; tanpa folder, cukup keterangan. */
  const luar = berkas?.folderKerja ? alasan !== null : false

  // Klik di luar chip menutup menu, supaya tidak menumpuk di balon lain.
  useEffect(() => {
    if (!menu) return
    const saatTekan = (e: PointerEvent): void => {
      if (akar.current?.contains(e.target as Node)) return
      setMenu(false)
      setUbah(false)
    }
    window.addEventListener('pointerdown', saatTekan, true)
    return () => window.removeEventListener('pointerdown', saatTekan, true)
  }, [menu])

  useEffect(() => {
    if (catatan === null) return
    const t = window.setTimeout(() => setCatatan(null), LAMA_CATATAN)
    return () => window.clearTimeout(t)
  }, [catatan])

  /** Buka lewat kanal main. Path di luar folder kerja chat ditolak di sini dan di main. */
  const buka = (mode: 'editor' | 'explorer'): void => {
    if (alasan !== null || !berkas) {
      setGalat(alasan ?? 'Chat ini belum punya folder kerja, jadi berkas tidak bisa dibuka.')
      setMenu(true)
      return
    }
    setSibuk(true)
    setGalat(null)
    void window.fungu.berkas
      .buka({
        node_id: berkas.nodeId,
        path: tautan.path,
        baris: tautan.baris,
        mode,
        editor: mode === 'editor' ? perintah : null
      })
      .then((hasil) => {
        setMenu(false)
        setCatatan(
          mode === 'explorer'
            ? 'Ditampilkan di Explorer.'
            : hasil.cara === 'sistem'
              ? 'Editor tidak ditemukan, dibuka dengan aplikasi bawaan.'
              : 'Dibuka di editor.'
        )
      })
      .catch((err: unknown) => {
        setGalat(pesanGalatBerkas(err))
        setMenu(true)
      })
      .finally(() => setSibuk(false))
  }

  const simpanEditor = (): void => {
    const nilai = simpanPerintahEditor(isian)
    setPerintah(nilai)
    setIsian(nilai)
    setUbah(false)
    setCatatan(`Perintah editor: ${nilai}`)
  }

  const saatKunci = (e: KeyboardEvent<HTMLSpanElement>): void => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    buka('editor')
  }

  const judul =
    alasan !== null
      ? `${tautan.path}\n${alasan}`
      : `${tautan.path}${tautan.baris === null ? '' : `:${tautan.baris}`}\nKlik: buka di editor · Klik kanan: tampilkan di Explorer`

  return (
    <span className={`chat-berkas${luar ? ' luar' : ''}`} ref={akar}>
      <span
        className="chat-berkas-chip"
        role="button"
        tabIndex={0}
        title={judul}
        aria-disabled={alasan !== null}
        onClick={() => buka('editor')}
        onContextMenu={(e: MouseEvent<HTMLSpanElement>) => {
          e.preventDefault()
          buka('explorer')
        }}
        onKeyDown={saatKunci}
      >
        <span className="chat-berkas-tanda">📄</span>
        <span className="chat-berkas-label">{label}</span>
        {tautan.baris !== null && <span className="chat-berkas-baris">:{tautan.baris}</span>}
      </span>
      <button
        type="button"
        className="chat-berkas-ubah"
        title="Pilihan lain untuk berkas ini"
        aria-label="Pilihan lain untuk berkas ini"
        aria-expanded={menu}
        onClick={() => {
          setMenu((m) => !m)
          setUbah(false)
          setGalat(null)
        }}
      >
        ▾
      </button>

      {menu && (
        <div className="chat-berkas-menu" role="menu">
          {/* Alasan langsung terlihat: tombol yang tidak bisa dipakai tidak boleh tampak biasa. */}
          {alasan !== null && <div className="chat-berkas-info chat-buang">⚠️ {alasan}</div>}
          <button
            type="button"
            className="chat-berkas-butir"
            disabled={alasan !== null}
            title={alasan ?? undefined}
            onClick={() => buka('editor')}
          >
            Buka di editor{perintah !== PERINTAH_EDITOR_BAWAAN ? ` (${perintah})` : ''}
          </button>
          <button
            type="button"
            className="chat-berkas-butir"
            disabled={alasan !== null}
            title={alasan ?? undefined}
            onClick={() => buka('explorer')}
          >
            Tampilkan di Explorer
          </button>
          {ubah ? (
            <div className="chat-berkas-ubah-baris">
              <input
                className="chat-berkas-isian"
                value={isian}
                spellCheck={false}
                aria-label="Perintah editor"
                placeholder={PERINTAH_EDITOR_BAWAAN}
                onChange={(e) => setIsian(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') simpanEditor()
                  if (e.key === 'Escape') {
                    e.stopPropagation()
                    setUbah(false)
                  }
                }}
              />
              <button type="button" className="chat-berkas-butir" onClick={simpanEditor}>
                Simpan
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="chat-berkas-butir"
              onClick={() => {
                setIsian(perintah)
                setUbah(true)
              }}
            >
              Ubah perintah editor…
            </button>
          )}
          {galat !== null && <div className="chat-berkas-info chat-buang">⚠️ {galat}</div>}
          {galat === null && sibuk && <div className="chat-berkas-info">Membuka…</div>}
        </div>
      )}
      {catatan !== null && <span className="chat-berkas-catatan">{catatan}</span>}
    </span>
  )
}
