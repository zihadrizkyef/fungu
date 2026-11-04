import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent,
  type ReactNode
} from 'react'
import type { Node } from '@shared/tipe'
import { daftarTujuan, hitungIsi } from './kelola-node'

/** Kerangka dialog: tirai gelap, Esc / klik di luar menutup. */
function Kerangka({
  judul,
  onTutup,
  peran,
  children
}: {
  judul: string
  onTutup: () => void
  peran: 'dialog' | 'alertdialog'
  children: ReactNode
}): JSX.Element {
  const saatKunci = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onTutup()
    }
  }
  return (
    <div
      className="kan-tirai"
      onPointerDown={(e) => e.target === e.currentTarget && onTutup()}
      onKeyDown={saatKunci}
    >
      <div className="kan-dialog" role={peran} aria-modal="true" aria-label={judul}>
        {children}
      </div>
    </div>
  )
}

interface PropsPindah {
  node: Node
  semua: readonly Node[]
  onPindah: (tujuanId: number) => void
  onTutup: () => void
}

/** Pilih grup tujuan. Node sendiri dan turunannya dinonaktifkan supaya tidak jadi induk sendiri. */
export function DialogPindah({ node, semua, onPindah, onTutup }: PropsPindah): JSX.Element {
  const baris = useMemo(() => daftarTujuan(semua, node.id), [semua, node.id])
  const [tujuan, setTujuan] = useState<number | null>(node.parent_id)
  const pertama = useRef<HTMLButtonElement>(null)
  useEffect(() => pertama.current?.focus(), [])
  const bolehPindah = tujuan !== null && tujuan !== node.parent_id
  const idPertama = baris.find((b) => !b.nonaktif)?.node.id

  return (
    <Kerangka judul={`Pindahkan ${node.nama}`} onTutup={onTutup} peran="dialog">
      <h3>Pindahkan “{node.nama}”</h3>
      <p>Pilih grup tujuan. Isinya ikut pindah.</p>
      <div className="kan-pohon-tujuan">
        {baris.map((b) => (
          <button
            key={b.node.id}
            ref={b.node.id === idPertama ? pertama : undefined}
            type="button"
            disabled={b.nonaktif}
            className={b.node.id === tujuan ? 'pilih' : undefined}
            style={{ paddingLeft: 9 + b.kedalaman * 18 }}
            onClick={() => setTujuan(b.node.id)}
          >
            <span>{b.node.ikon ?? '📁'}</span>
            {b.node.nama}
            {b.sekarang ? (
              <small>sekarang di sini</small>
            ) : b.nonaktif ? (
              <small>tidak bisa</small>
            ) : null}
          </button>
        ))}
      </div>
      <div className="kan-aksi">
        <button type="button" onClick={onTutup}>
          Batal
        </button>
        <button
          type="button"
          className="utama"
          disabled={!bolehPindah}
          onClick={() => tujuan !== null && onPindah(tujuan)}
        >
          Pindahkan
        </button>
      </div>
    </Kerangka>
  )
}

interface PropsHapus {
  node: Node
  semua: readonly Node[]
  onHapus: () => void
  onArsipSaja: () => void
  onTutup: () => void
}

/** Hapus permanen tidak bisa diurungkan, jadi ada konfirmasi dan tawaran "Arsipkan saja". */
export function DialogHapus({
  node,
  semua,
  onHapus,
  onArsipSaja,
  onTutup
}: PropsHapus): JSX.Element {
  const isi = useMemo(() => hitungIsi(semua, node.id), [semua, node.id])
  const batal = useRef<HTMLButtonElement>(null)
  useEffect(() => batal.current?.focus(), [])
  const apa =
    node.jenis === 'grup'
      ? `Grup ini dan ${isi.chat.toLocaleString('id-ID')} chat di dalamnya `
      : 'Chat ini beserta seluruh riwayatnya '

  return (
    <Kerangka judul={`Hapus ${node.nama}`} onTutup={onTutup} peran="alertdialog">
      <h3>Hapus “{node.nama}” selamanya?</h3>
      <p>
        {apa}akan hilang dan <b>tidak bisa dikembalikan</b>. Kalau ragu, pakai <b>Arsipkan</b>.
      </p>
      <div className="kan-aksi">
        <button type="button" ref={batal} onClick={onTutup}>
          Batal
        </button>
        <button type="button" onClick={onArsipSaja}>
          Arsipkan saja
        </button>
        <button type="button" className="bahaya" onClick={onHapus}>
          Hapus selamanya
        </button>
      </div>
    </Kerangka>
  )
}
