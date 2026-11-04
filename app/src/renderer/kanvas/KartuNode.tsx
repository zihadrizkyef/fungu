import type { CSSProperties, JSX } from 'react'
import { LABEL_STATUS, URUTAN_HITUNG, WARNA_STATUS, type Kartu } from './pohon'
import type { Kotak } from './tata-letak'

interface Props {
  kartu: Kartu
  kotak: Kotak
}

/** Satu kotak node di kanvas: grup (berisi judul + badge status) atau chat (judul + baris terakhir). */
export function KartuNode({ kartu, kotak }: Props): JSX.Element {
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
    // Panel daftar lengkap menyusul di T-059; sementara kartu ini belum membuka apa-apa.
    return (
      <div className="kan-node kan-lainnya" style={gaya} title="Daftar lengkap menyusul">
        ＋ {kartu.lainnya.toLocaleString('id-ID')} chat lainnya
      </div>
    )
  }

  if (node.jenis === 'chat') {
    const status = kartu.status ?? 'nunggu'
    return (
      <div className={`kan-node kan-chat ${status}`} style={gaya}>
        <div className="kan-judul">
          <span>💬</span>
          <span className="kan-nama">{node.nama}</span>
          <span className="kan-pill">{LABEL_STATUS[status]}</span>
        </div>
        <div className="kan-akhir-chat">{kartu.ringkasan ?? 'Belum ada pesan.'}</div>
      </div>
    )
  }

  return (
    <div className="kan-node kan-grup" style={gaya}>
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
          // Klik belum membuka daftar beres; itu bagian T-059.
          <span className="kan-chip-beres" title="Chat yang sudah beres, tidak digambar di kanvas">
            ✓ {kartu.beres}
          </span>
        )}
      </div>
    </div>
  )
}
