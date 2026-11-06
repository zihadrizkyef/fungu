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
import { namaFolder } from '../chat/komposer'
import { daftarTujuan, hitungIsi, namaValid } from './kelola-node'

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
  /** Pindah beberapa node sekaligus (multi-select); `node` dipakai untuk judul dan induk awal. */
  ids?: readonly number[]
  semua: readonly Node[]
  onPindah: (tujuanId: number) => void
  onTutup: () => void
}

/** Pilih grup tujuan. Node sendiri dan turunannya dinonaktifkan supaya tidak jadi induk sendiri. */
export function DialogPindah({ node, ids, semua, onPindah, onTutup }: PropsPindah): JSX.Element {
  const baris = useMemo(() => daftarTujuan(semua, ids ?? node.id), [semua, ids, node.id])
  const [tujuan, setTujuan] = useState<number | null>(node.parent_id)
  const pertama = useRef<HTMLButtonElement>(null)
  useEffect(() => pertama.current?.focus(), [])
  const bolehPindah = tujuan !== null && tujuan !== node.parent_id
  const idPertama = baris.find((b) => !b.nonaktif)?.node.id

  return (
    <Kerangka judul={`Pindahkan ${node.nama}`} onTutup={onTutup} peran="dialog">
      <h3>{ids && ids.length > 1 ? `Pindahkan ${ids.length} node` : `Pindahkan “${node.nama}”`}</h3>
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
  /** Hapus beberapa node sekaligus (multi-select): jumlah node dan chat yang ikut hilang. */
  banyak?: { jumlah: number; chat: number }
  semua: readonly Node[]
  onHapus: () => void
  onArsipSaja: () => void
  onTutup: () => void
}

/** Hapus permanen tidak bisa diurungkan, jadi ada konfirmasi dan tawaran "Arsipkan saja". */
export function DialogHapus({
  node,
  banyak,
  semua,
  onHapus,
  onArsipSaja,
  onTutup
}: PropsHapus): JSX.Element {
  const isi = useMemo(() => hitungIsi(semua, node.id), [semua, node.id])
  const batal = useRef<HTMLButtonElement>(null)
  useEffect(() => batal.current?.focus(), [])
  const apa = banyak
    ? `${banyak.jumlah} node terpilih dan ${banyak.chat.toLocaleString('id-ID')} chat di dalamnya `
    : node.jenis === 'grup'
      ? `Grup ini dan ${isi.chat.toLocaleString('id-ID')} chat di dalamnya `
      : 'Chat ini beserta seluruh riwayatnya '

  return (
    <Kerangka judul={`Hapus ${node.nama}`} onTutup={onTutup} peran="alertdialog">
      <h3>
        {banyak ? `Hapus ${banyak.jumlah} node selamanya?` : `Hapus “${node.nama}” selamanya?`}
      </h3>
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

interface PropsFolder {
  node: Node
  semua: readonly Node[]
  /** Folder yang akan diwarisi bila node ini tidak punya folder sendiri; null = tidak ada. */
  warisan: { path: string; nama: string } | null
  /** Folder node ini sudah tidak ada di disk. */
  hilang: boolean
  /** `null` = hapus pengaturan folder node ini. */
  onSimpan: (path: string | null) => void
  onTutup: () => void
  /**
   * Node yang baru dibuat (T-090): nama bisa diganti di sini, folder wajib dipilih (atau ikut induk),
   * dan Batal berarti node tidak jadi dibuat. `nama` = nama yang sudah dirapikan.
   */
  baru?: { onSimpan: (nama: string, path: string | null) => void; onBatal: () => void }
}

/** Atur folder kerja satu node: ikut grup di atasnya, atau folder sendiri lewat dialog Windows (T-069). */
export function DialogFolder({
  node,
  semua,
  warisan,
  hilang,
  onSimpan,
  onTutup,
  baru
}: PropsFolder): JSX.Element {
  if (baru) return <DialogFolderBaru node={node} warisan={warisan} baru={baru} />
  const awal = node.folder_kerja
  const [mode, setMode] = useState<'ikut' | 'khusus'>(awal ? 'khusus' : 'ikut')
  const [jalur, setJalur] = useState<string | null>(awal)
  const pertama = useRef<HTMLButtonElement>(null)
  useEffect(() => pertama.current?.focus(), [])
  const grup = node.jenis === 'grup'
  const sebutan = grup ? 'grup ini' : 'chat ini'
  const jumlahChat = useMemo(() => hitungIsi(semua, node.id).chat, [semua, node.id])

  const pilih = async (): Promise<void> => {
    try {
      const path = await window.fungu.folder.pilih()
      if (path === null) return
      setJalur(path)
      setMode('khusus')
    } catch (err) {
      console.error('Gagal memilih folder', err)
    }
  }

  const bolehSimpan = awal ? jalur !== null && jalur !== awal : mode === 'khusus' && jalur !== null

  return (
    <Kerangka judul={`Folder kerja ${node.nama}`} onTutup={onTutup} peran="dialog">
      <h3>Folder kerja · {node.nama}</h3>
      {awal ? (
        <>
          <div className="kan-jalur">
            <code title={jalur ?? ''}>{jalur}</code>
            <button type="button" ref={pertama} onClick={() => void pilih()}>
              Ganti…
            </button>
          </div>
          {hilang && jalur === awal && (
            <p className="kan-salah">Folder ini tidak ditemukan di disk. Pilih folder lain.</p>
          )}
          <p>
            {grup
              ? `Dipakai oleh ${jumlahChat.toLocaleString('id-ID')} chat di grup ini yang tidak punya folder sendiri.`
              : 'Dipakai agent di chat ini sebagai tempat kerjanya.'}
          </p>
        </>
      ) : (
        <>
          <label className="kan-pilihan">
            <input
              type="radio"
              name="mode-folder"
              checked={mode === 'ikut'}
              onChange={() => setMode('ikut')}
            />
            <span>
              {warisan ? (
                <>
                  Ikut grup <b>{warisan.nama}</b>
                  <small title={warisan.path}>{warisan.path}</small>
                </>
              ) : (
                <>
                  Tanpa folder
                  <small>Belum ada folder kerja di atas {sebutan}.</small>
                </>
              )}
            </span>
          </label>
          <label className="kan-pilihan">
            <input
              type="radio"
              name="mode-folder"
              checked={mode === 'khusus'}
              onChange={() => setMode('khusus')}
            />
            <span>
              Folder khusus {sebutan}
              <small>Pilih folder sendiri{warisan ? ', menimpa folder grup' : ''}.</small>
            </span>
          </label>
          <div className="kan-jalur">
            <code title={jalur ?? ''}>{jalur ? namaFolder(jalur) : 'belum dipilih'}</code>
            <button type="button" ref={pertama} onClick={() => void pilih()}>
              Pilih folder…
            </button>
          </div>
        </>
      )}
      <div className="kan-aksi">
        {awal && (
          <button type="button" onClick={() => onSimpan(null)}>
            Hapus pengaturan
          </button>
        )}
        <span className="kan-renggang" />
        <button type="button" onClick={onTutup}>
          Batal
        </button>
        <button
          type="button"
          className="utama"
          disabled={!bolehSimpan}
          onClick={() => jalur !== null && onSimpan(jalur)}
        >
          Simpan
        </button>
      </div>
    </Kerangka>
  )
}

/** Popup node baru: ganti nama, lalu pilih folder kerja (atau ikut induk). Batal = node dibuang (T-090). */
function DialogFolderBaru({
  node,
  warisan,
  baru
}: {
  node: Node
  warisan: { path: string; nama: string } | null
  baru: NonNullable<PropsFolder['baru']>
}): JSX.Element {
  const [nama, setNama] = useState(node.nama)
  const [mode, setMode] = useState<'ikut' | 'khusus'>(warisan ? 'ikut' : 'khusus')
  const [jalur, setJalur] = useState<string | null>(null)
  const elNama = useRef<HTMLInputElement>(null)
  useEffect(() => {
    elNama.current?.focus()
    elNama.current?.select()
  }, [])

  const pilih = async (): Promise<void> => {
    try {
      const path = await window.fungu.folder.pilih()
      if (path === null) return
      setJalur(path)
      setMode('khusus')
    } catch (err) {
      console.error('Gagal memilih folder', err)
    }
  }
  const namaBersih = namaValid(nama)
  const bolehSimpan = namaBersih !== null && (mode === 'ikut' || jalur !== null)
  const simpan = (): void => {
    if (namaBersih === null || !bolehSimpan) return
    baru.onSimpan(namaBersih, mode === 'ikut' ? null : jalur)
  }

  return (
    <Kerangka judul="Node baru" onTutup={baru.onBatal} peran="dialog">
      <input
        ref={elNama}
        className="kan-edit kan-nama-dialog"
        value={nama}
        maxLength={200}
        aria-label="Nama node"
        onChange={(e) => setNama(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && simpan()}
      />
      {warisan && (
        <button
          type="button"
          className={`kan-opsi-folder${mode === 'ikut' ? ' pilih' : ''}`}
          onClick={() => setMode('ikut')}
        >
          <b>Folder induk</b>
          <small title={warisan.path}>{warisan.path}</small>
        </button>
      )}
      <button
        type="button"
        className={`kan-opsi-folder${mode === 'khusus' ? ' pilih' : ''}`}
        onClick={() => void pilih()}
      >
        <b>{jalur ? namaFolder(jalur) : 'Pilih folder…'}</b>
        {jalur && <small title={jalur}>{jalur}</small>}
      </button>
      <div className="kan-aksi">
        <button type="button" onClick={baru.onBatal}>
          Batal
        </button>
        <button type="button" className="utama" disabled={!bolehSimpan} onClick={simpan}>
          Simpan
        </button>
      </div>
    </Kerangka>
  )
}
