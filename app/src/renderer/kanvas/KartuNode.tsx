import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type KeyboardEvent,
  type MouseEvent
} from 'react'
import { namaMasihBawaan } from '@shared/konstanta'
import { useJudulMasuk } from './judul-masuk'
import type { TabDaftarChat } from '@shared/tipe'
import { namaFolder } from '../chat/komposer'
import { IkonKartu, type NamaIkonKartu } from './ikon-kartu'
import { SISI_UKURAN } from './ukuran-node'
import { namaValid, potongTengah, type JenisNode } from './kelola-node'
import { PratinjauMini } from './PratinjauMini'
import { LABEL_STATUS, URUTAN_HITUNG, WARNA_STATUS, type Kartu } from './pohon'
import { formatToken, formatUsd } from './pemakaian'
import { adaBarisInfo, type Kotak } from './tata-letak'

/** Yang diperlukan kartu untuk mengelola node (T-023, T-090). */
export interface KelolaKartu {
  terpilihId: number | null
  /** Node yang ikut terpilih lewat Ctrl+klik (multi-select, T-090). */
  dipilih: ReadonlySet<number>
  /** Kartu yang namanya sedang diisi; `baru` = node yang baru dibuat. */
  edit: { id: number; baru: boolean } | null
  /** `tambah` = Ctrl/Cmd ditekan: ikut/lepas dari pilihan banyak. */
  onPilih: (id: number, tambah: boolean) => void
  onMenu: (id: number, x: number, y: number) => void
  onTambah: (indukId: number, jenis: JenisNode) => void
  /** Ikon fokus: masuk ke grup itu (menggantikan klik 2× lama). */
  onFokus: (id: number) => void
  /** Tandai chat beres (hanya chat yang sudah punya sesi). */
  onBeres: (id: number) => void
  onHapus: (id: number) => void
  /** `teks` null = nama tidak berubah. */
  onSimpanNama: (id: number, teks: string | null) => void
  /** Esc: node baru dibuang, nama lama dikembalikan. */
  onBatalNama: (id: number) => void
  /** Folder kerja yang sudah tidak ada di disk (T-069). */
  folderHilang: ReadonlySet<string>
  /** Buka dialog folder kerja node ini. */
  onFolder: (id: number) => void
}

interface Props {
  kartu: Kartu
  kotak: Kotak
  /** Buka panel "Semua chat di grup" pada tab tertentu (chip `✓ N` dan kartu "+N"). */
  onBukaDaftar: (grupId: number, tab: TabDaftarChat) => void
  /** Lipat atau buka grup (T-024). */
  onLipat: (grupId: number, lipat: boolean) => void
  kelola: KelolaKartu
}

/** Isian nama langsung di kartu. Enter / klik di luar menyimpan, Esc membatalkan. */
function IsianNama({
  nama,
  baru,
  onSimpan,
  onBatal
}: {
  nama: string
  baru: boolean
  onSimpan: (teks: string | null) => void
  onBatal: () => void
}): JSX.Element {
  const el = useRef<HTMLInputElement>(null)
  const [salah, setSalah] = useState(false)
  /** Mencegah simpan ganda: Enter lalu blur saat kartu dilepas. */
  const selesai = useRef(false)

  useEffect(() => {
    el.current?.focus()
    el.current?.select()
  }, [])

  const simpan = (): void => {
    if (selesai.current) return
    const bersih = namaValid(el.current?.value ?? '')
    if (bersih === null) return setSalah(true)
    selesai.current = true
    onSimpan(bersih === nama ? null : bersih)
  }
  const saatKunci = (e: KeyboardEvent<HTMLInputElement>): void => {
    e.stopPropagation()
    if (e.key === 'Enter') simpan()
    else if (e.key === 'Escape') {
      selesai.current = true
      onBatal()
    }
  }
  const saatBlur = (): void => {
    if (selesai.current) return
    // Nama tidak valid saat kehilangan fokus: pakai nama semula, jangan menahan user.
    if (namaValid(el.current?.value ?? '') === null) {
      selesai.current = true
      onSimpan(null)
    } else simpan()
  }

  return (
    <>
      <input
        ref={el}
        className={`kan-edit${salah ? ' salah' : ''}`}
        defaultValue={nama}
        maxLength={200}
        aria-label="Nama node"
        onKeyDown={saatKunci}
        onChange={() => setSalah(false)}
        onBlur={saatBlur}
      />
      <div className="kan-petunjuk">
        <kbd>Enter</kbd> simpan · <kbd>Esc</kbd> {baru ? 'batal' : 'kembali'}
      </div>
    </>
  )
}

/** Chip biaya dan token di kartu (T-051). Grup menampilkan jumlah seluruh cabangnya (Σ). */
function ChipPemakaian({ kartu }: { kartu: Kartu }): JSX.Element | null {
  const p = kartu.pemakaian
  if (p === null) return null
  const grup = kartu.node.jenis === 'grup'
  const token = `${formatToken(p.token)} token`
  return (
    <>
      {p.biaya > 0 ? (
        <span
          className="kan-mini uang"
          title={grup ? 'Biaya seluruh chat di grup ini' : 'Biaya chat ini'}
        >
          {grup ? 'Σ ' : ''}
          {formatUsd(p.biaya)}
        </span>
      ) : null}
      {grup ? (
        p.biayaHariIni > 0 ? (
          <span className="kan-mini uang" title="Biaya hari ini">
            hari ini {formatUsd(p.biayaHariIni)}
          </span>
        ) : p.biaya === 0 ? (
          <span className="kan-mini uang">Σ {token}</span>
        ) : null
      ) : (
        <>
          <span className="kan-mini uang">{token}</span>
          {p.biaya === 0 ? (
            <span className="kan-mini" title="Provider ini tidak melaporkan harga">
              tanpa biaya
            </span>
          ) : null}
        </>
      )}
    </>
  )
}

/** Batas huruf nama folder di chip: grup lebih sempit karena ikonnya lebih banyak. */
const MAKS_CHIP_GRUP = 12
const MAKS_CHIP_CHAT = 18

/** Chip folder kerja: sendiri / dari induk / hilang, atau peringatan belum ada (T-069). */
function ChipFolder({ kartu, kelola }: { kartu: Kartu; kelola: KelolaKartu }): JSX.Element | null {
  const { folder } = kartu
  const buka = (e: MouseEvent): void => {
    e.stopPropagation()
    kelola.onFolder(kartu.node.id)
  }
  if (folder === null) {
    if (!kartu.perluFolder) return null
    return (
      <button
        type="button"
        className="kan-mini kosong"
        title="Belum punya folder kerja. Alat tulis dan jalankan perintah butuh folder. Klik untuk mengatur."
        onClick={buka}
      >
        Belum ada folder
      </button>
    )
  }
  const hilang = kelola.folderHilang.has(folder.path)
  const warisan = folder.asal === 'warisan'
  const maks = kartu.node.jenis === 'grup' ? MAKS_CHIP_GRUP : MAKS_CHIP_CHAT
  const teks = hilang ? 'Folder tidak ditemukan' : potongTengah(namaFolder(folder.path), maks)
  return (
    <span className="kan-chip-bungkus">
      <button
        type="button"
        className={`kan-mini${warisan ? ' warisan' : ''}${hilang ? ' hilang' : ''}`}
        onClick={buka}
      >
        {teks}
      </button>
      {/* Hanya path folder, dan hanya saat chip ini yang di-hover. */}
      <span className="kan-tip" role="tooltip">
        {folder.path}
      </span>
    </span>
  )
}

/** Ikon aksi di kanan baris bawah: selalu terlihat tapi redup, menguat saat kartu di-hover (T-090, opsi B). */
function IkonAksi({ kartu, kelola }: { kartu: Kartu; kelola: KelolaKartu }): JSX.Element {
  const id = kartu.node.id
  const tombol = (
    nama: NamaIkonKartu,
    tip: string,
    aksi: () => void,
    bahaya = false
  ): JSX.Element => (
    <button
      type="button"
      className={`kan-ib${bahaya ? ' bahaya' : ''}`}
      data-tip={tip}
      aria-label={tip}
      onClick={(e) => {
        e.stopPropagation()
        aksi()
      }}
    >
      <IkonKartu nama={nama} />
    </button>
  )
  return (
    <div className="kan-aksi-kartu">
      {kartu.node.jenis === 'grup' ? (
        <>
          {tombol('chat', 'Bikin chat', () => kelola.onTambah(id, 'chat'))}
          {tombol('node', 'Bikin node di dalam', () => kelola.onTambah(id, 'grup'))}
          {tombol('folder', 'Working directory', () => kelola.onFolder(id))}
          {tombol('fokus', 'Fokus ke grup ini', () => kelola.onFokus(id))}
        </>
      ) : (
        <>
          {tombol('beres', 'Tandai beres', () => kelola.onBeres(id))}
          {tombol('hapus', 'Hapus…', () => kelola.onHapus(id), true)}
        </>
      )}
    </div>
  )
}

/** Baris bawah kartu: chip pemakaian (T-051) dan folder kerja (T-069) di kiri, ikon aksi di kanan. */
function BarisInfo({ kartu, kelola }: { kartu: Kartu; kelola: KelolaKartu }): JSX.Element | null {
  if (!adaBarisInfo(kartu)) return null
  return (
    <div className="kan-info">
      <ChipPemakaian kartu={kartu} />
      <ChipFolder kartu={kartu} kelola={kelola} />
      <IkonAksi kartu={kartu} kelola={kelola} />
    </div>
  )
}

/** Delapan pegangan ubah ukuran (tepi + pojok). Tidak terlihat: hanya kursor yang berubah (T-092). */
function PeganganUkuran(): JSX.Element {
  return (
    <>
      {SISI_UKURAN.map((sisi) => (
        <span key={sisi} className="kan-rz" data-sisi={sisi} />
      ))}
    </>
  )
}

/** Satu kotak node di kanvas: grup (berisi judul + badge status) atau chat (judul + baris terakhir). */
export function KartuNode({ kartu, kotak, onBukaDaftar, onLipat, kelola }: Props): JSX.Element {
  const { node } = kartu
  const warna = node.jenis === 'chat' && kartu.status ? WARNA_STATUS[kartu.status] : kartu.warna
  const gaya = {
    left: kotak.x,
    top: kotak.y,
    width: kotak.w,
    minHeight: kotak.h,
    '--c': warna
  } as CSSProperties

  // Chat yang belum berjudul tampil redup; judul yang baru datang masuk dengan halus (T-098).
  const bawaan = node.jenis === 'chat' && namaMasihBawaan(node.nama)
  const judulMasuk = useJudulMasuk(node.jenis === 'chat' ? node.nama : null)

  const mengedit = kelola.edit?.id === node.id ? kelola.edit : null
  const terpilih = kelola.terpilihId === node.id || kelola.dipilih.has(node.id)
  const kelasPilih = terpilih ? ' terpilih' : ''
  const namaEl = mengedit ? (
    <IsianNama
      nama={node.nama}
      baru={mengedit.baru}
      onSimpan={(teks) => kelola.onSimpanNama(node.id, teks)}
      onBatal={() => kelola.onBatalNama(node.id)}
    />
  ) : (
    <span
      key={judulMasuk ? `j-${node.nama}` : undefined}
      className={`kan-nama${bawaan ? ' bawaan' : ''}${judulMasuk ? ' judul-masuk' : ''}`}
      title={node.jenis === 'chat' ? 'Klik 2× untuk ganti nama' : undefined}
    >
      {node.nama}
      {node.bintang ? <span className="kan-bintang"> ★</span> : null}
    </span>
  )
  const tombolLebih = mengedit ? null : (
    <button
      type="button"
      className="kan-more"
      aria-label={`Aksi untuk ${node.nama}`}
      aria-haspopup="menu"
      onClick={(e) => {
        e.stopPropagation()
        const r = e.currentTarget.getBoundingClientRect()
        kelola.onMenu(node.id, r.left, r.bottom + 4)
      }}
    >
      ⋯
    </button>
  )
  const saatMenuKanan = (e: MouseEvent): void => {
    e.preventDefault()
    kelola.onMenu(node.id, e.clientX, e.clientY)
  }

  if (kartu.lainnya !== null) {
    // `parent_id` kartu ini adalah grup yang chat-nya tidak muat (lihat `kartuLainnya`).
    const grupId = node.parent_id
    return (
      <div
        className="kan-node kan-lainnya"
        style={gaya}
        title="Lihat semua chat di grup ini"
        onClick={() => grupId !== null && onBukaDaftar(grupId, 'aktif')}
      >
        ＋ {kartu.lainnya.toLocaleString('id-ID')} chat lainnya
      </div>
    )
  }

  if (node.jenis === 'chat') {
    const status = kartu.status ?? 'nunggu'
    return (
      <div
        className={`kan-node kan-chat ${status}${kelasPilih}${mengedit ? ' mengedit' : ''}`}
        style={gaya}
        data-node-id={node.id}
        onClick={(e) => kelola.onPilih(node.id, e.ctrlKey || e.metaKey)}
        onContextMenu={saatMenuKanan}
      >
        <div className="kan-judul">
          {namaEl}
          {!mengedit && <span className="kan-pill">{LABEL_STATUS[status]}</span>}
          {tombolLebih}
        </div>
        {kartu.ringkasan && <div className="kan-akhir-chat">{kartu.ringkasan}</div>}
        <BarisInfo kartu={kartu} kelola={kelola} />
        {!mengedit && <PeganganUkuran />}
      </div>
    )
  }

  // Akar tidak bisa dilipat; grup yang tidak punya isi tidak punya apa-apa untuk dilipat.
  const bisaDilipat = node.parent_id !== null && (kartu.dilipat || kartu.anak.length > 0)

  return (
    <div
      className={`kan-node kan-grup${kelasPilih}${mengedit ? ' mengedit' : ''}`}
      style={gaya}
      data-node-id={node.id}
      onClick={(e) => kelola.onPilih(node.id, e.ctrlKey || e.metaKey)}
      onContextMenu={saatMenuKanan}
    >
      <div className="kan-judul">
        {node.ikon && <span>{node.ikon}</span>}
        {namaEl}
        <span className="kan-hitung">
          {URUTAN_HITUNG.filter((s) => kartu.hitung[s]).map((s) => (
            <b key={s} style={{ background: WARNA_STATUS[s] }} title={LABEL_STATUS[s]}>
              {kartu.hitung[s]}
            </b>
          ))}
        </span>
        {kartu.beres > 0 && (
          <span
            className="kan-chip-beres"
            title="Chat yang sudah beres, tidak digambar di kanvas. Klik untuk melihat."
            onClick={(e) => {
              e.stopPropagation()
              onBukaDaftar(node.id, 'beres')
            }}
          >
            ✓ {kartu.beres}
          </span>
        )}
        {bisaDilipat && (
          <button
            type="button"
            className="kan-tog"
            title={kartu.dilipat ? 'Buka' : 'Lipat'}
            aria-label={kartu.dilipat ? `Buka grup ${node.nama}` : `Lipat grup ${node.nama}`}
            onClick={(e) => {
              e.stopPropagation()
              onLipat(node.id, !kartu.dilipat)
            }}
          >
            {kartu.dilipat ? '▸' : '▾'}
          </button>
        )}
        {tombolLebih}
      </div>
      <BarisInfo kartu={kartu} kelola={kelola} />
      {!mengedit && <PeganganUkuran />}
      {kartu.dilipat && (
        <>
          <div className="kan-embed">
            <PratinjauMini kartu={kartu} />
          </div>
          <div className="kan-embed-cap">
            {kartu.jumlahChat.toLocaleString('id-ID')} chat di dalam
          </div>
        </>
      )}
    </div>
  )
}
