import { useEffect, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react'
import type { Node } from '@shared/tipe'
import { labelIdChat } from '../chat/id-chat'

export type AksiMenu =
  | 'tambah-chat'
  | 'tambah-grup'
  | 'ganti-nama'
  | 'pindah'
  | 'atur-folder'
  | 'bintang'
  | 'reset-posisi'
  | 'salin-id'
  | 'salin-agent'
  | 'arsip'
  | 'hapus'

interface Props {
  node: Node
  /** Titik layar tempat menu dibuka (tombol ⋯ atau klik kanan). */
  x: number
  y: number
  /** Nama folder kerja yang berlaku sekarang (teks kecil di menu); kosong = belum ada. */
  folderSekarang?: string | null
  /** Chat yang sudah berjalan: folder kerja dikunci, butir menu nonaktif (K-53). */
  folderKunci?: boolean
  onPilih: (aksi: AksiMenu) => void
  onTutup: () => void
}

/** Menu aksi satu node: dibuka dari tombol ⋯ atau klik kanan, bisa dioperasikan dengan panah. */
export function MenuNode({
  node,
  x,
  y,
  folderSekarang,
  folderKunci = false,
  onPilih,
  onTutup
}: Props): JSX.Element {
  const el = useRef<HTMLDivElement>(null)
  const [posisi, setPosisi] = useState({ x, y })
  const grup = node.jenis === 'grup'

  // Jaga menu tetap di dalam jendela.
  useLayoutEffect(() => {
    const r = el.current?.getBoundingClientRect()
    if (!r) return
    setPosisi({
      x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8))
    })
  }, [x, y])

  useEffect(() => {
    el.current?.querySelector('button')?.focus()
    const tekanLuar = (e: PointerEvent): void => {
      if (!el.current?.contains(e.target as globalThis.Node)) onTutup()
    }
    document.addEventListener('pointerdown', tekanLuar, true)
    return () => document.removeEventListener('pointerdown', tekanLuar, true)
  }, [onTutup])

  const saatKunci = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onTutup()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const tombol = [...(el.current?.querySelectorAll('button') ?? [])]
    const i = tombol.indexOf(document.activeElement as HTMLButtonElement)
    const arah = e.key === 'ArrowDown' ? 1 : -1
    tombol[(i + arah + tombol.length) % tombol.length]?.focus()
  }

  const butir = (
    aksi: AksiMenu,
    ikon: string,
    label: string,
    pintas?: string,
    bahaya = false,
    nonaktif = false,
    catatan?: string | null
  ): JSX.Element => (
    <button
      type="button"
      role="menuitem"
      className={bahaya ? 'bahaya' : undefined}
      disabled={nonaktif}
      onClick={() => onPilih(aksi)}
    >
      <span className="kiri">{ikon}</span>
      {label}
      {catatan && <small className="catatan">{catatan}</small>}
      {pintas && <kbd>{pintas}</kbd>}
    </button>
  )

  return (
    <div
      ref={el}
      className="kan-menu"
      role="menu"
      aria-label={`Aksi untuk ${node.nama}`}
      style={{ left: posisi.x, top: posisi.y }}
      onKeyDown={saatKunci}
    >
      {grup && (
        <>
          {butir('tambah-chat', '💬', 'Tambah chat di sini')}
          {butir('tambah-grup', '📁', 'Tambah grup di sini')}
          <hr />
        </>
      )}
      {butir('ganti-nama', '✎', 'Ganti nama', 'F2')}
      {butir(
        'atur-folder',
        '📂',
        'Working directory…',
        undefined,
        false,
        folderKunci,
        folderKunci ? 'Terkunci' : folderSekarang
      )}
      {butir('pindah', '↪', 'Pindahkan ke…')}
      {butir('bintang', '★', node.bintang ? 'Lepas bintang' : 'Bintangi (fokus hari ini)')}
      {butir(
        'reset-posisi',
        '⭯',
        'Kembalikan posisi',
        undefined,
        false,
        !node.geser_x && !node.geser_y
      )}
      {!grup && (
        <>
          <hr />
          {butir('salin-id', '#', 'Salin ID chat', undefined, false, false, labelIdChat(node.id))}
          {butir('salin-agent', '⧉', 'Salin untuk agent')}
        </>
      )}
      <hr />
      {butir('arsip', '🗄', 'Arsipkan', 'Del')}
      {butir('hapus', '✕', 'Hapus selamanya…', undefined, true)}
    </div>
  )
}
