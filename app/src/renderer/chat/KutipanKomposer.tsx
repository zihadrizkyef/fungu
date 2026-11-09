/**
 * Kutipan percakapan di komposer (T-129, GAP-FITUR A29): popover kecil saat teks di balon
 * dipilih, lalu chips kutipan yang menunggu ikut terkirim di atas kotak tulis.
 */
import { useState, type JSX } from 'react'
import { salinTeks } from './salin'
import { BATAS_KUTIPAN, cuplikKutipan, labelSumber, type Kutipan } from './kutipan'

/**
 * Popover yang muncul tepat di bawah teks terpilih di balon pesan. Posisinya relatif
 * terhadap panel (`x`, `y` dalam piksel), pemanggil yang menghitungnya dari posisi pilihan.
 */
export function PopoverKutip({
  x,
  y,
  teks,
  pesan,
  onTambah,
  onTutup
}: {
  x: number
  y: number
  /** Isi yang akan dikutip, sudah dirapikan. */
  teks: string
  /** Pemberitahuan di dalam popover (mis. batas 8 kutipan sudah penuh). */
  pesan: string | null
  onTambah: () => void
  onTutup: () => void
}): JSX.Element {
  const [tersalin, setTersalin] = useState(false)
  return (
    <div
      className="chat-kutip-pop"
      role="menu"
      aria-label="Kutip potongan ini"
      style={{ left: x, top: y }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button type="button" role="menuitem" onClick={onTambah}>
        Tambah ke komposer
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          void salinTeks(teks).then((ok) => {
            if (!ok) return
            setTersalin(true)
            window.setTimeout(() => setTersalin(false), 1400)
          })
        }}
      >
        {tersalin ? 'Tersalin' : 'Salin'}
      </button>
      {pesan !== null && (
        <span className="chat-kutip-pop-pesan" role="status">
          {pesan}
          <button
            type="button"
            className="chat-kutip-pop-tutup"
            aria-label="Tutup"
            onClick={onTutup}
          >
            ✕
          </button>
        </span>
      )}
    </div>
  )
}

/**
 * Baris chip kutipan di atas kotak tulis: isi potongan (dipotong), sumber singkat, tombol
 * buang, dan penghitung `2 dari 8`.
 */
export function BarisKutipan({
  daftar,
  sekarang,
  onBuang
}: {
  daftar: readonly Kutipan[]
  sekarang: number
  onBuang: (id: string) => void
}): JSX.Element {
  return (
    <div className="chat-kutip-baris" aria-label="Kutipan yang akan ikut terkirim">
      {daftar.map((k) => (
        <span className="chat-kutip" key={k.id}>
          <span className="chat-kutip-isi" title={k.teks}>
            {cuplikKutipan(k.teks)}
          </span>
          <span className="chat-kutip-dari">{labelSumber(k.peran, k.waktu, sekarang)}</span>
          <button
            type="button"
            className="chat-kutip-buang"
            title="Buang kutipan"
            aria-label={`Buang kutipan: ${cuplikKutipan(k.teks, 40)}`}
            onClick={() => onBuang(k.id)}
          >
            ✕
          </button>
        </span>
      ))}
      <span className="chat-kutip-hitung">
        {daftar.length} dari {BATAS_KUTIPAN}
      </span>
    </div>
  )
}
