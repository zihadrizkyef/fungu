import type { CSSProperties, JSX } from 'react'
import type { TabDaftarChat } from '@shared/tipe'
import { PratinjauMini } from './PratinjauMini'
import { LABEL_STATUS, URUTAN_HITUNG, WARNA_STATUS, type Kartu } from './pohon'
import type { Kotak } from './tata-letak'

interface Props {
  kartu: Kartu
  kotak: Kotak
  /** Buka panel "Semua chat di grup" pada tab tertentu (chip `✓ N` dan kartu "+N"). */
  onBukaDaftar: (grupId: number, tab: TabDaftarChat) => void
  /** Lipat atau buka grup (T-024). */
  onLipat: (grupId: number, lipat: boolean) => void
}

/** Satu kotak node di kanvas: grup (berisi judul + badge status) atau chat (judul + baris terakhir). */
export function KartuNode({ kartu, kotak, onBukaDaftar, onLipat }: Props): JSX.Element {
  const { node } = kartu
  const warna = node.jenis === 'chat' && kartu.status ? WARNA_STATUS[kartu.status] : kartu.warna
  const gaya = {
    left: kotak.x,
    top: kotak.y,
    width: kotak.w,
    height: kotak.h,
    '--c': warna
  } as CSSProperties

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
      <div className={`kan-node kan-chat ${status}`} style={gaya} data-node-id={node.id}>
        <div className="kan-judul">
          <span>💬</span>
          <span className="kan-nama">{node.nama}</span>
          <span className="kan-pill">{LABEL_STATUS[status]}</span>
        </div>
        <div className="kan-akhir-chat">{kartu.ringkasan ?? 'Belum ada pesan.'}</div>
      </div>
    )
  }

  // Akar tidak bisa dilipat; grup yang tidak punya isi tidak punya apa-apa untuk dilipat.
  const bisaDilipat = node.parent_id !== null && (kartu.dilipat || kartu.anak.length > 0)

  return (
    <div className="kan-node kan-grup" style={gaya} data-node-id={node.id}>
      <div className="kan-judul">
        <span>{node.ikon ?? '📁'}</span>
        <span className="kan-nama">{node.nama}</span>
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
      </div>
      {kartu.dilipat && (
        <>
          <div className="kan-embed">
            <PratinjauMini kartu={kartu} />
          </div>
          <div className="kan-embed-cap">
            {kartu.jumlahChat.toLocaleString('id-ID')} chat di dalam · klik 2× untuk masuk
          </div>
        </>
      )}
    </div>
  )
}
