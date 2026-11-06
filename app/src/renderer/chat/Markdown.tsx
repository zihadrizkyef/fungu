import { createContext, isValidElement, useContext, useEffect, useRef, useState } from 'react'
import type { JSX, PointerEvent as PeristiwaPointer, ReactNode } from 'react'
import type { Element } from 'hast'
import type { Components } from 'react-markdown'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { bacaTautanBerkas } from '@shared/berkas'
import type { InfoBerkasChat } from './berkas-chat'
import { pesanGalatBerkas } from './berkas-chat'
import type { GambarJawaban } from './galeri-gambar'
import {
  AMBANG_RODA,
  ZOOM_MAKS,
  ZOOM_MIN,
  batasiZoom,
  bersihkanUrlJawaban,
  gambarDalamBlok,
  gambarDariJalurDalamBlok,
  gambarDariNode,
  gambarDariSumber,
  gambarLuarDiizinkan,
  folderDariJalur,
  jalurGambarDiLuarFolder,
  namaDariJalur,
  urlDariJalur,
  indeksBerikut,
  keteranganGambar,
  labelGaleri,
  namaBerkasGambar,
  persenZoom,
  rapatkanGambarBerurutan,
  zoomBerikut,
  zoomDariRoda
} from './galeri-gambar'
import { TautanBerkas } from './TautanBerkas'
import { AksiGambar } from './AksiGambar'
import { adalahMermaid } from './diagram-mermaid'
import { DiagramMermaid } from './DiagramMermaid'
import { rapikanMathBlok, rapikanSetengahJadi } from './markdown-rapi'
import { bacaTabel, csvDariTabel, markdownDariTabel, namaBerkasCsv } from './tabel-rapi'

/** Chat pemilik jawaban (id + folder kerja) untuk tautan berkas di balon ini. */
const KonteksBerkas = createContext<InfoBerkasChat | undefined>(undefined)
/** `true` saat komponen `code` dirender di dalam blok kode (bukan kode sebaris). */
const KonteksBlokKode = createContext(false)

/** Teks polos dari anak React (kode sebaris biasanya cuma satu string). */
function teksPolos(anak: ReactNode): string {
  if (typeof anak === 'string' || typeof anak === 'number') return String(anak)
  if (Array.isArray(anak)) return anak.map(teksPolos).join('')
  if (isValidElement<{ children?: ReactNode }>(anak)) return teksPolos(anak.props.children)
  return ''
}

/** Bahasa dari anak `<code className="language-ts hljs">` di dalam blok kode. */
function bahasaDari(anak: ReactNode): string | null {
  if (!isValidElement<{ className?: string }>(anak)) return null
  const kelas = anak.props.className ?? ''
  const cocok = /language-([\w+-]+)/.exec(kelas)
  return cocok ? cocok[1]! : null
}

/**
 * Salin teks ke clipboard; `navigator.clipboard` bisa tak tersedia di halaman `file://`,
 * jadi ada cadangan `execCommand`. Tidak pernah melempar: gagal salin cukup `false`,
 * supaya UI tidak menampilkan error hanya karena clipboard diblokir.
 */
async function salinTeks(teks: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(teks)
    return true
  } catch {
    // Lanjut ke cara lama di bawah.
  }
  try {
    const kotak = document.createElement('textarea')
    kotak.value = teks
    kotak.style.position = 'fixed'
    kotak.style.opacity = '0'
    document.body.append(kotak)
    kotak.select()
    const berhasil = document.execCommand('copy')
    kotak.remove()
    return berhasil
  } catch {
    return false
  }
}

/** Tombol kecil dengan tanda "Tersalin" singkat. Dipakai kepala blok kode dan kepala tabel. */
function TombolSalin({
  ambilTeks,
  judul = 'Salin'
}: {
  ambilTeks: () => string
  judul?: string
}): JSX.Element {
  const [tersalin, setTersalin] = useState(false)

  const salin = (): void => {
    void salinTeks(ambilTeks()).then((berhasil) => {
      if (!berhasil) return
      setTersalin(true)
      window.setTimeout(() => setTersalin(false), 1400)
    })
  }

  return (
    <button type="button" className="chat-md-tombol" title={judul} onClick={salin}>
      {tersalin ? '✓ Tersalin' : 'Salin'}
    </button>
  )
}

/**
 * Blok kode: label bahasa, tombol bungkus baris, dan tombol salin.
 * Pewarnaan sintaksnya dari `rehype-highlight` (kelas `hljs-*`), warnanya di `chat.css`.
 */
function BlokKode({ children }: { children?: ReactNode }): JSX.Element {
  const pre = useRef<HTMLPreElement | null>(null)
  const [dibungkus, setDibungkus] = useState(false)
  const bahasa = bahasaDari(children)

  return (
    <div className={`chat-md-blok${dibungkus ? ' dibungkus' : ''}`}>
      <div className="chat-md-blok-atas">
        {bahasa !== null && <span className="chat-md-blok-bahasa">{bahasa}</span>}
        <button
          type="button"
          className="chat-md-tombol"
          title={dibungkus ? 'Jangan bungkus baris' : 'Bungkus baris panjang'}
          onClick={() => setDibungkus((b) => !b)}
        >
          {dibungkus ? '↩' : '⤶'}
        </button>
        <TombolSalin ambilTeks={() => pre.current?.textContent ?? ''} />
      </div>
      <pre ref={pre}>
        <KonteksBlokKode.Provider value={true}>{children}</KonteksBlokKode.Provider>
      </pre>
    </div>
  )
}

/** `true` selagi balon jawaban masih bertumbuh; diagram menunggu sampai utuh. */
const KonteksHidup = createContext(false)

/** Blok ```mermaid → diagram (T-083); blok kode lain tetap `BlokKode`. */
function PreAtauDiagram({ children }: { children?: ReactNode }): JSX.Element {
  const hidup = useContext(KonteksHidup)
  const blok = <BlokKode>{children}</BlokKode>
  if (!adalahMermaid(bahasaDari(children))) return blok
  return <DiagramMermaid kode={teksPolos(children)} hidup={hidup} cadangan={blok} />
}

/** Unduh CSV lewat Blob + anchor `download`; tidak perlu kanal main baru. */
function unduhCsv(isi: string, nama: string): void {
  try {
    const blob = new Blob([isi], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const tautan = document.createElement('a')
    tautan.href = url
    tautan.download = nama
    document.body.append(tautan)
    tautan.click()
    tautan.remove()
    // Objek URL baru boleh dibuang setelah unduhan sempat mulai.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (err) {
    console.error('Gagal mengunduh CSV', err)
  }
}

/**
 * Pratinjau besar satu tabel: dialog di dalam panel chat (bukan jendela baru).
 * Bertumpuk di atas seluruh panel — `.chat-panel` sudah `position: relative`, dan
 * leluhur yang tidak ber-`position` tidak ikut memotongnya. Bisa digeser dua arah.
 */
function PratinjauTabel({
  label,
  markdown,
  csv,
  children,
  onTutup
}: {
  label: string
  markdown: string
  csv: string
  children?: ReactNode
  onTutup: () => void
}): JSX.Element {
  const tutup = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    tutup.current?.focus({ preventScroll: true })
    // Ditangkap di fase capture supaya Esc hanya menutup pratinjau: tanpa ini,
    // pintasan Esc kanvas ikut jalan dan panel chat-nya ikut tertutup.
    const saatKunci = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onTutup()
    }
    window.addEventListener('keydown', saatKunci, true)
    return () => window.removeEventListener('keydown', saatKunci, true)
  }, [onTutup])

  return (
    <div
      className="chat-md-pratinjau"
      role="dialog"
      aria-label="Pratinjau tabel"
      onPointerDown={(e) => e.target === e.currentTarget && onTutup()}
    >
      <div className="chat-md-pratinjau-kotak">
        <div className="chat-md-pratinjau-atas">
          <b>Pratinjau tabel</b>
          <span className="chat-md-tabel-label">{label}</span>
          <TombolSalin ambilTeks={() => markdown} judul="Salin tabel sebagai Markdown" />
          <button
            type="button"
            className="chat-md-tombol"
            onClick={() => unduhCsv(csv, namaBerkasCsv(new Date()))}
          >
            Unduh CSV
          </button>
          <button
            type="button"
            ref={tutup}
            className="chat-md-tombol"
            onClick={onTutup}
            title="Tutup pratinjau"
          >
            ✕ Tutup
          </button>
        </div>
        <div className="chat-md-pratinjau-gulir">
          <table>{children}</table>
        </div>
      </div>
    </div>
  )
}

/**
 * Tabel jawaban AI: kepala bertombol (salin Markdown, unduh CSV, pratinjau besar),
 * badan yang bisa digeser dua arah, dan kepala tabel yang lengket saat digeser.
 * Isinya dibaca dari AST `node` yang diberikan `react-markdown`, bukan parse ulang.
 */
function Tabel({
  node,
  children
}: {
  node?: Element | undefined
  children?: ReactNode
}): JSX.Element {
  const isi = node === undefined ? { kepala: [], baris: [] } : bacaTabel(node)
  const [pratinjau, setPratinjau] = useState(false)
  const markdown = markdownDariTabel(isi)
  const csv = csvDariTabel(isi)
  const label =
    isi.kepala.length === 0
      ? 'Tabel'
      : `Tabel · ${isi.kepala.length} kolom · ${isi.baris.length} baris`

  return (
    <>
      <div className="chat-md-tabel">
        {isi.kepala.length > 0 && (
          <div className="chat-md-tabel-atas">
            <span className="chat-md-tabel-label">{label}</span>
            <TombolSalin ambilTeks={() => markdown} judul="Salin tabel sebagai Markdown" />
            <button
              type="button"
              className="chat-md-tombol"
              onClick={() => unduhCsv(csv, namaBerkasCsv(new Date()))}
              title="Unduh tabel sebagai berkas CSV"
            >
              Unduh CSV
            </button>
            <button
              type="button"
              className="chat-md-tombol"
              title="Perbesar tabel"
              aria-label="Perbesar tabel"
              onClick={() => setPratinjau(true)}
            >
              ⤢
            </button>
          </div>
        )}
        <div className="chat-md-tabel-gulir">
          <table>{children}</table>
        </div>
      </div>
      {/* Pratinjau di luar bingkai tabel: bingkai itu `overflow: hidden`. */}
      {pratinjau && (
        <PratinjauTabel
          label={label}
          markdown={markdown}
          csv={csv}
          onTutup={() => setPratinjau(false)}
        >
          {children}
        </PratinjauTabel>
      )}
    </>
  )
}

/* ------------------------------------------------------------------------- *
 * Gambar di jawaban agent (T-081)
 * ------------------------------------------------------------------------- */

/**
 * Kotak pengganti saat gambar tidak bisa dimuat. Sejak sekarang CSP `img-src 'self' data:`,
 * jadi gambar `https://…` memang tidak tampil — kotak ini menjelaskan alasannya, bukan
 * diam-diam kosong (K-37).
 */
function KotakGambar({ gambar }: { gambar: GambarJawaban }): JSX.Element {
  const ket = keteranganGambar(gambar)
  return (
    <div className="chat-gambar-blok">
      <span className="chat-gambar-blok-tanda" aria-hidden="true">
        🖼
      </span>
      <span className="chat-gambar-blok-isi">
        <b>Gambar tidak bisa dimuat.</b>{' '}
        {gambar.alasan ?? 'Berkasnya tidak terbaca (mungkin sudah dipindah atau diblokir).'}
        {ket !== '' && <span className="chat-gambar-blok-ket"> — {ket}</span>}
      </span>
    </div>
  )
}

/**
 * Pratinjau gambar: dialog di dalam panel chat, pola yang sama dengan `PratinjauTabel`.
 * Zoom lewat tombol −/＋ dan roda mouse, geser dengan drag saat sudah diperbesar,
 * tombol unduh (kanal `berkas:unduh-gambar`, tanpa `fetch` di renderer), dan `n / N`
 * untuk pindah gambar di galeri. Esc dan klik latar menutup.
 */
function PratinjauGambar({
  daftar,
  awal,
  onTutup
}: {
  daftar: GambarJawaban[]
  awal: number
  onTutup: () => void
}): JSX.Element {
  const [indeks, setIndeks] = useState(() =>
    Math.min(Math.max(0, awal), Math.max(0, daftar.length - 1))
  )
  const [zoom, setZoom] = useState(1)
  const [geser, setGeser] = useState({ x: 0, y: 0 })
  const [menyeret, setMenyeret] = useState(false)
  /** Animasi transform dimatikan sebentar saat roda/drag, supaya mengikuti mouse (K-09). */
  const [diam, setDiam] = useState(false)
  const [sibuk, setSibuk] = useState(false)
  const [catatan, setCatatan] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const tutup = useRef<HTMLButtonElement | null>(null)
  const panggung = useRef<HTMLDivElement | null>(null)
  const gambarEl = useRef<HTMLImageElement | null>(null)
  /** Ukuran gambar saat zoom 1; `offsetWidth` tidak ikut terpengaruh `transform: scale`. */
  const dasar = useRef({ w: 0, h: 0 })
  const seret = useRef<{ x: number; y: number; gx: number; gy: number } | null>(null)
  const sisaRoda = useRef(0)
  const jamDiam = useRef<number | null>(null)
  const zoomRef = useRef(1)

  const berkas = useContext(KonteksBerkas)
  const gambar = daftar[indeks]
  const banyak = daftar.length > 1
  const ket = gambar === undefined ? '' : keteranganGambar(gambar)

  /** Tahan geseran supaya gambar tidak bisa ditarik keluar dari panggung. */
  const batasiGeser = (x: number, y: number, z: number): { x: number; y: number } => {
    const p = panggung.current
    const d = dasar.current
    if (p === null || d.w === 0) return { x: 0, y: 0 }
    const bx = Math.max(0, (d.w * z - p.clientWidth) / 2)
    const by = Math.max(0, (d.h * z - p.clientHeight) / 2)
    return { x: Math.min(bx, Math.max(-bx, x)), y: Math.min(by, Math.max(-by, y)) }
  }

  const ubahZoom = (nilai: number): void => {
    const z = batasiZoom(nilai)
    zoomRef.current = z
    setZoom(z)
    setGeser((s) => batasiGeser(s.x, s.y, z))
  }

  const kehendakiDiam = (): void => {
    setDiam(true)
    if (jamDiam.current !== null) window.clearTimeout(jamDiam.current)
    jamDiam.current = window.setTimeout(() => setDiam(false), 200)
  }

  /** Ukuran gambar pada zoom 1 berubah setelah gambar selesai dimuat atau panel diubah. */
  const ukur = (): void => {
    const g = gambarEl.current
    if (g === null) return
    dasar.current = { w: g.offsetWidth, h: g.offsetHeight }
    setGeser((s) => batasiGeser(s.x, s.y, zoomRef.current))
  }

  const pindah = (arah: 1 | -1): void => {
    setIndeks((i) => indeksBerikut(i, daftar.length, arah))
    dasar.current = { w: 0, h: 0 }
    setGeser({ x: 0, y: 0 })
    setCatatan(null)
    setGalat(null)
  }

  const unduh = (): void => {
    if (gambar === undefined || berkas === undefined) return
    setSibuk(true)
    setGalat(null)
    setCatatan(null)
    void window.fungu.berkas
      .unduhGambar({
        node_id: berkas.nodeId,
        sumber: gambar.sumber,
        nama: namaBerkasGambar(gambar, new Date(), banyak ? indeks + 1 : 1)
      })
      .then((hasil) => {
        if (hasil.cara === 'tersimpan') setCatatan('✓ Tersimpan')
        else if (hasil.cara === 'gagal') setGalat(hasil.pesan)
      })
      .catch((err: unknown) => setGalat(pesanGalatBerkas(err)))
      .finally(() => setSibuk(false))
  }

  useEffect(() => {
    tutup.current?.focus({ preventScroll: true })
    // Fase capture, sama seperti pratinjau tabel: Esc hanya menutup dialog ini, panel
    // chat di belakangnya tidak ikut tertutup.
    const saatKunci = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onTutup()
    }
    window.addEventListener('keydown', saatKunci, true)
    return () => window.removeEventListener('keydown', saatKunci, true)
  }, [onTutup])

  // Roda mouse: `onWheel` React dipasang pasif, jadi `preventDefault` harus lewat
  // pendengar sendiri. Delta kecil dari trackpad diakumulasi supaya tidak melompat.
  useEffect(() => {
    const p = panggung.current
    if (p === null) return
    const saatRoda = (e: WheelEvent): void => {
      e.preventDefault()
      sisaRoda.current += e.deltaY
      if (Math.abs(sisaRoda.current) < AMBANG_RODA) return
      const nilai = sisaRoda.current
      sisaRoda.current = 0
      kehendakiDiam()
      ubahZoom(zoomDariRoda(zoomRef.current, nilai))
    }
    p.addEventListener('wheel', saatRoda, { passive: false })
    return () => p.removeEventListener('wheel', saatRoda)
    // Sekali pasang: semua nilainya dibaca dari ref/state fungsional.
  }, [])

  // Panel chat bisa ditarik lebarnya: ukur ulang dan rapikan geseran.
  useEffect(() => {
    const p = panggung.current
    if (p === null || typeof ResizeObserver === 'undefined') return
    const pengamat = new ResizeObserver(() => ukur())
    pengamat.observe(p)
    return () => pengamat.disconnect()
  }, [])

  useEffect(
    () => () => {
      if (jamDiam.current !== null) window.clearTimeout(jamDiam.current)
    },
    []
  )

  const mulaiSeret = (e: PeristiwaPointer<HTMLDivElement>): void => {
    if (e.button !== 0 || zoomRef.current <= ZOOM_MIN) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    seret.current = { x: e.clientX, y: e.clientY, gx: geser.x, gy: geser.y }
    setMenyeret(true)
  }

  const lanjutSeret = (e: PeristiwaPointer<HTMLDivElement>): void => {
    const s = seret.current
    if (s === null) return
    setGeser(batasiGeser(s.gx + (e.clientX - s.x), s.gy + (e.clientY - s.y), zoomRef.current))
  }

  const akhirSeret = (e: PeristiwaPointer<HTMLDivElement>): void => {
    if (seret.current === null) return
    seret.current = null
    setMenyeret(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  if (gambar === undefined) return <></>

  return (
    <div
      className="chat-md-pratinjau"
      role="dialog"
      aria-label={
        banyak ? `Pratinjau gambar ${indeks + 1} dari ${daftar.length}` : 'Pratinjau gambar'
      }
      onPointerDown={(e) => e.target === e.currentTarget && onTutup()}
    >
      <div className="chat-md-pratinjau-kotak">
        <div className="chat-md-pratinjau-atas">
          {banyak ? (
            <div className="chat-md-grup" role="group" aria-label="Pindah gambar">
              <button
                type="button"
                className="chat-md-tombol"
                title="Gambar sebelumnya"
                aria-label="Gambar sebelumnya"
                onClick={() => pindah(-1)}
              >
                ‹
              </button>
              <span className="chat-md-gambar-hitung">
                {indeks + 1} / {daftar.length}
              </span>
              <button
                type="button"
                className="chat-md-tombol"
                title="Gambar berikutnya"
                aria-label="Gambar berikutnya"
                onClick={() => pindah(1)}
              >
                ›
              </button>
            </div>
          ) : (
            <b>Gambar</b>
          )}
          <span className="chat-md-gambar-jarak" />
          <div className="chat-md-grup" role="group" aria-label="Zoom">
            <button
              type="button"
              className="chat-md-tombol"
              title="Perkecil"
              aria-label="Perkecil"
              disabled={zoom <= ZOOM_MIN}
              onClick={() => ubahZoom(zoomBerikut(zoom, -1))}
            >
              −
            </button>
            <button
              type="button"
              className="chat-md-tombol chat-md-gambar-zoom"
              title="Kembalikan ke pas layar"
              onClick={() => ubahZoom(ZOOM_MIN)}
            >
              {persenZoom(zoom)}
            </button>
            <button
              type="button"
              className="chat-md-tombol"
              title="Perbesar"
              aria-label="Perbesar"
              disabled={zoom >= ZOOM_MAKS}
              onClick={() => ubahZoom(zoomBerikut(zoom, 1))}
            >
              ＋
            </button>
          </div>
          <button
            type="button"
            className="chat-md-tombol utama"
            title="Simpan gambar ke komputer"
            disabled={sibuk || berkas === undefined}
            onClick={unduh}
          >
            {sibuk ? 'Menyimpan…' : (catatan ?? 'Unduh')}
          </button>
          <button
            type="button"
            ref={tutup}
            className="chat-md-tombol"
            onClick={onTutup}
            title="Tutup pratinjau (Esc)"
            aria-label="Tutup pratinjau"
          >
            ✕
          </button>
          {ket !== '' && <span className="chat-md-gambar-ket">{ket}</span>}
        </div>
        {galat !== null && <div className="chat-md-gambar-galat">⚠️ {galat}</div>}
        <div
          ref={panggung}
          className={`chat-md-gambar-panggung${zoom > ZOOM_MIN ? ' bisa-geser' : ''}${
            menyeret ? ' seret' : ''
          }${diam ? ' diam' : ''}`}
          onPointerDown={mulaiSeret}
          onPointerMove={lanjutSeret}
          onPointerUp={akhirSeret}
          onPointerCancel={akhirSeret}
          onPointerLeave={akhirSeret}
        >
          <img
            ref={gambarEl}
            src={gambar.tampil ?? gambar.sumber}
            alt={gambar.alt}
            draggable={false}
            onLoad={ukur}
            style={{ transform: `translate(${geser.x}px, ${geser.y}px) scale(${zoom})` }}
          />
        </div>
      </div>
    </div>
  )
}

/** Satu gambar berdiri sendiri: tampil biasa, tapi bisa diklik untuk pratinjau besar. */
function GambarSatu({ gambar }: { gambar: GambarJawaban }): JSX.Element {
  const [buka, setBuka] = useState(false)
  const [gagal, setGagal] = useState(false)
  const berkas = useContext(KonteksBerkas)
  const ket = keteranganGambar(gambar)

  if (gambar.tampil === null || gagal) return <KotakGambar gambar={gambar} />

  return (
    <>
      {/* Ikon aksi saudara dari tombol gambar (bukan anaknya): tombol tidak boleh bersarang. */}
      <div className="chat-gambar-bungkus">
        <button
          type="button"
          className="chat-gambar-satu"
          title={ket === '' ? 'Perbesar gambar' : `${ket}\nKlik untuk memperbesar`}
          aria-label={ket === '' ? 'Perbesar gambar' : `Perbesar gambar: ${ket}`}
          onClick={() => setBuka(true)}
        >
          <img
            src={gambar.tampil}
            alt={gambar.alt}
            loading="lazy"
            draggable={false}
            onError={() => setGagal(true)}
          />
        </button>
        <AksiGambar gambar={gambar} berkas={berkas} />
      </div>
      {ket !== '' && <div className="chat-gambar-ket">{ket}</div>}
      {buka && <PratinjauGambar daftar={[gambar]} awal={0} onTutup={() => setBuka(false)} />}
    </>
  )
}

/** Satu ubin galeri; klik = buka pratinjau pada gambar itu. */
function UbinGambar({
  gambar,
  nomor,
  onBuka
}: {
  gambar: GambarJawaban
  nomor: number
  onBuka: () => void
}): JSX.Element {
  const [gagal, setGagal] = useState(false)
  const berkas = useContext(KonteksBerkas)
  const ket = keteranganGambar(gambar)

  if (gambar.tampil === null || gagal) {
    return (
      <div className="chat-galeri-ubin gagal" title={gambar.alasan ?? ket}>
        <span className="chat-galeri-ubin-tanda" aria-hidden="true">
          🖼
        </span>
        <span className="chat-galeri-ubin-teks">Tidak bisa dimuat</span>
      </div>
    )
  }

  return (
    <div className="chat-galeri-sel">
      <button
        type="button"
        className="chat-galeri-ubin"
        title={ket === '' ? 'Perbesar gambar' : `${ket}\nKlik untuk memperbesar`}
        aria-label={ket === '' ? 'Perbesar gambar' : `Perbesar gambar: ${ket}`}
        onClick={onBuka}
      >
        <img
          src={gambar.tampil}
          alt={gambar.alt}
          loading="lazy"
          draggable={false}
          onError={() => setGagal(true)}
        />
      </button>
      <AksiGambar gambar={gambar} nomor={nomor} berkas={berkas} kecil />
    </div>
  )
}

/**
 * Dua gambar berurutan atau lebih dalam satu balon → satu galeri (grid). Klik ubin
 * membuka pratinjau yang sama dengan gambar tunggal, jadi tidak ada dua cara melihat.
 */
function GaleriGambar({ daftar }: { daftar: GambarJawaban[] }): JSX.Element {
  const [buka, setBuka] = useState<number | null>(null)

  return (
    <>
      <div className="chat-galeri">
        <div className="chat-galeri-atas">
          <span className="chat-galeri-label">{labelGaleri(daftar.length)}</span>
          <span className="chat-galeri-petunjuk">klik untuk memperbesar</span>
        </div>
        <div className="chat-galeri-isi">
          {daftar.map((g, i) => (
            <UbinGambar key={i} gambar={g} nomor={i + 1} onBuka={() => setBuka(i)} />
          ))}
        </div>
      </div>
      {buka !== null && (
        <PratinjauGambar daftar={daftar} awal={buka} onTutup={() => setBuka(null)} />
      )}
    </>
  )
}

/**
 * Paragraf: kalau isinya hanya gambar (boleh dipisah spasi/`<br>`), digambar sebagai
 * gambar tunggal atau galeri. Paragraf bercampur teks tetap paragraf biasa supaya
 * kalimatnya tidak hilang.
 */
function Paragraf({ node, children }: { node?: Element; children?: ReactNode }): JSX.Element {
  const berkas = useContext(KonteksBerkas)
  const gambar = node === undefined ? null : gambarDalamBlok(node, berkas?.folderKerja)
  if (gambar === null) {
    // Paragraf biasa; path gambar di folder kerja yang disebut di dalamnya ikut tampil
    // sebagai thumbnail di bawahnya (T-084), bila berkasnya memang ada.
    const dariJalur = node === undefined ? [] : gambarDariJalurDalamBlok(node, berkas?.folderKerja)
    // Gambar di luar folder kerja (mis. scratchpad): kartu "Izinkan", bukan galat (T-087).
    const luar = node === undefined ? [] : jalurGambarDiLuarFolder(node, berkas?.folderKerja)
    if (dariJalur.length === 0 && luar.length === 0) return <p>{children}</p>
    return (
      <>
        <p>{children}</p>
        {dariJalur.length > 0 && <GaleriJalur daftar={dariJalur} />}
        {luar.length > 0 && <GaleriLuar daftar={luar} />}
      </>
    )
  }
  const pertama = gambar[0]
  if (pertama === undefined) return <p>{children}</p>
  if (gambar.length === 1) return <GambarSatu gambar={pertama} />
  return <GaleriGambar daftar={gambar} />
}

/**
 * Thumbnail dari path yang disebut di teks (T-084). Setiap kandidat dimuat dulu di
 * latar; yang gagal (berkas tidak ada, bukan gambar) dibuang tanpa kotak galat, karena
 * jawabannya tidak meminta gambar itu tampil.
 */
function GaleriJalur({ daftar }: { daftar: GambarJawaban[] }): JSX.Element {
  const [ada, setAda] = useState<string[]>([])
  const kunci = daftar.map((g) => g.tampil ?? '').join('|')
  useEffect(() => {
    let batal = false
    setAda([])
    for (const g of daftar) {
      const url = g.tampil
      if (url === null) continue
      const img = new Image()
      img.onload = (): void => {
        if (!batal) setAda((a) => (a.includes(url) ? a : [...a, url]))
      }
      img.src = url
    }
    return () => {
      batal = true
    }
    // `kunci` mewakili isi `daftar` supaya identitas array baru tidak memuat ulang.
  }, [kunci])
  const tampil = daftar.filter((g) => g.tampil !== null && ada.includes(g.tampil))
  if (tampil.length === 0) return <></>
  const pertama = tampil[0]
  if (tampil.length === 1 && pertama !== undefined) return <GambarSatu gambar={pertama} />
  return <GaleriGambar daftar={tampil} />
}

/** Path (per chat) yang sudah diizinkan user; sama dengan izin di main, hilang saat app ditutup. */
const SUDAH_DIIZINKAN = new Set<string>()
const kunciIzinLokal = (nodeId: number, jalur: string): string =>
  `${nodeId}|${jalur.replace(/\\/g, '/').toLowerCase()}`

/** Kartu satu gambar di luar folder kerja: tombol Izinkan, lalu gambarnya tampil biasa. */
function KartuGambarLuar({
  jalur,
  berkas
}: {
  jalur: string
  berkas: InfoBerkasChat
}): JSX.Element {
  const [izin, setIzin] = useState(() => SUDAH_DIIZINKAN.has(kunciIzinLokal(berkas.nodeId, jalur)))
  const [sibuk, setSibuk] = useState(false)
  const [galat, setGalat] = useState<string | null>(null)

  if (izin) return <GambarSatu gambar={gambarLuarDiizinkan(jalur)} />

  const izinkan = (): void => {
    setSibuk(true)
    setGalat(null)
    void window.fungu.berkas
      .izinkan({ node_id: berkas.nodeId, path: jalur })
      .then(() => {
        SUDAH_DIIZINKAN.add(kunciIzinLokal(berkas.nodeId, jalur))
        setIzin(true)
      })
      .catch((err: unknown) => setGalat(pesanGalatBerkas(err)))
      .finally(() => setSibuk(false))
  }

  const folder = folderDariJalur(jalur)
  return (
    <div className="chat-kartu-luar">
      <span className="chat-kartu-luar-ikon" aria-hidden="true">
        🖼
      </span>
      <span className="chat-kartu-luar-isi">
        <b>{namaDariJalur(jalur)}</b>
        <span title={jalur}>Di luar folder kerja{folder === '' ? '' : ` · ${folder}`}</span>
        {galat !== null && <span className="chat-kartu-luar-galat">⚠️ {galat}</span>}
        <span className="chat-kartu-luar-petunjuk">
          Klik Izinkan untuk menampilkan gambar dan membuka foldernya. Berlaku untuk chat ini selama
          Fungu terbuka.
        </span>
      </span>
      <button type="button" className="chat-md-tombol utama" disabled={sibuk} onClick={izinkan}>
        {sibuk ? 'Memeriksa…' : 'Izinkan'}
      </button>
    </div>
  )
}

/**
 * Gambar yang disebut di jawaban tapi ada di luar folder kerja (T-087, opsi C). Berkasnya
 * diperiksa dulu di latar (yang tidak ada dibuang diam-diam, seperti `GaleriJalur`); yang
 * ada jadi kartu dengan tombol Izinkan. Tanpa klik user, gambarnya tidak pernah tampil.
 */
function GaleriLuar({ daftar }: { daftar: string[] }): JSX.Element {
  const berkas = useContext(KonteksBerkas)
  const [ada, setAda] = useState<string[]>([])
  const kunci = daftar.join('|')
  useEffect(() => {
    let batal = false
    setAda([])
    for (const jalur of daftar) {
      const img = new Image()
      img.onload = (): void => {
        if (!batal) setAda((a) => (a.includes(jalur) ? a : [...a, jalur]))
      }
      img.src = urlDariJalur(jalur)
    }
    return () => {
      batal = true
    }
    // `kunci` mewakili isi `daftar`.
  }, [kunci])
  if (berkas === undefined) return <></>
  return (
    <>
      {daftar
        .filter((j) => ada.includes(j))
        .map((j) => (
          <KartuGambarLuar key={j} jalur={j} berkas={berkas} />
        ))}
    </>
  )
}

/**
 * Gambar yang dikembalikan tool (Read gambar, screenshot), dipakai kartu tool (T-084).
 * Sumbernya `data:` URL, jadi tidak butuh folder kerja; `berkas` hanya untuk tombol Unduh.
 */
export function GambarHasilAlat({
  sumber,
  keterangan = '',
  berkas
}: {
  sumber: string[]
  /** Ringkasan tool asal gambar (mis. "Baca gambar.png"), dipakai sebagai keterangan. */
  keterangan?: string
  berkas?: InfoBerkasChat
}): JSX.Element {
  const daftar = sumber
    .map((s, i) =>
      gambarDariSumber(
        s,
        sumber.length > 1 && keterangan !== '' ? `${keterangan} (${i + 1})` : keterangan,
        '',
        berkas?.folderKerja
      )
    )
    .filter((g): g is GambarJawaban => g !== null)
  const pertama = daftar[0]
  if (pertama === undefined) return <></>
  return (
    <KonteksBerkas.Provider value={berkas}>
      <div className="chat-md chat-gambar-alat">
        {daftar.length === 1 ? <GambarSatu gambar={pertama} /> : <GaleriGambar daftar={daftar} />}
      </div>
    </KonteksBerkas.Provider>
  )
}

/** Gambar di dalam teks bercampur (mis. di dalam butir daftar): tetap bisa diklik. */
function Gambar({
  node,
  src,
  alt,
  title
}: {
  node?: Element
  src?: string
  alt?: string
  title?: string
}): JSX.Element {
  const berkas = useContext(KonteksBerkas)
  const gambar =
    node !== undefined
      ? gambarDariNode(node, berkas?.folderKerja)
      : gambarDariSumber(src ?? '', alt ?? '', title ?? '', berkas?.folderKerja)
  if (gambar === null) return <></>
  return <GambarSatu gambar={gambar} />
}

/**
 * Tautan di jawaban: path berkas jadi chip yang bisa diklik (T-082), tautan lain tetap
 * dibuka browser lewat `target="_blank"` (`setWindowOpenHandler` di main).
 */
function TautanA({ href, children }: { href?: string; children?: ReactNode }): JSX.Element {
  const berkas = useContext(KonteksBerkas)
  const tautan = bacaTautanBerkas(href)
  if (tautan !== null)
    return (
      <TautanBerkas tautan={tautan} berkas={berkas}>
        {children}
      </TautanBerkas>
    )
  // `[![gambar](a.png)](https://…)`: gambarnya sendiri yang bisa diklik, jangan ditumpuk
  // dalam tautan — tombol di dalam `<a>` bukan susunan yang sah.
  if (isValidElement(children) && children.type === Gambar) return <>{children}</>
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

/**
 * Kode: di dalam blok kode diteruskan apa adanya (kelas `language-*`/`hljs` harus sampai
 * ke `BlokKode`), sedangkan kode sebaris yang isinya path berkas jadi chip (T-082).
 * Mode `ketat`: nama berkasnya harus jelas (ada titik atau nomor baris) supaya
 * `` `a/b` `` biasa tidak ikut jadi chip.
 */
function Kode({ className, children }: { className?: string; children?: ReactNode }): JSX.Element {
  const dalamBlok = useContext(KonteksBlokKode)
  const berkas = useContext(KonteksBerkas)
  const tautan =
    dalamBlok || (className ?? '').includes('language-')
      ? null
      : bacaTautanBerkas(teksPolos(children), { ketat: true })
  if (tautan === null) return <code className={className}>{children}</code>
  return <TautanBerkas tautan={tautan} berkas={berkas} />
}

/**
 * Pengganti sebagian elemen bawaan `react-markdown`:
 * - tautan selalu dibuka di browser (target `_blank` → `setWindowOpenHandler` di main),
 *   jadi klik tautan tidak mengalihkan jendela aplikasi; path berkas jadi chip (T-082);
 * - blok kode diberi label bahasa, tombol bungkus baris, dan tombol salin;
 * - tabel dapat kepala bertombol (salin Markdown, unduh CSV, pratinjau besar) dan
 *   bisa digeser dua arah dengan kepala tabel yang lengket;
 * - gambar bisa diklik untuk pratinjau; paragraf yang isinya hanya gambar berurutan
 *   jadi satu galeri (T-081).
 *
 * Sisanya diatur lewat CSS `.chat-md …` di `chat.css`. HTML mentah tidak dirender
 * (tanpa `rehype-raw`), jadi jawaban agent tidak bisa menyisipkan elemen ke panel.
 */
const BAGIAN: Components = {
  a: TautanA,
  code: Kode,
  pre: ({ children }) => <PreAtauDiagram>{children}</PreAtauDiagram>,
  table: ({ node, children }) => <Tabel node={node}>{children}</Tabel>,
  p: ({ node, children }) => <Paragraf node={node}>{children}</Paragraf>,
  img: ({ node, src, alt, title }) => <Gambar node={node} src={src} alt={alt} title={title} />
}

/**
 * Jawaban agent sebagai Markdown berformat: GFM (tabel, garis coret, tautan otomatis,
 * daftar tugas, catatan kaki), matematika KaTeX (`$…$` dan `$$…$$`), dan blok kode
 * berwarna.
 *
 * `hidup` = balon ini masih bertumbuh (streaming). Hanya di keadaan itu tanda markdown
 * yang belum selesai dirapikan lebih dulu (T-079); pesan yang sudah utuh tidak disentuh
 * supaya riwayat yang tersimpan tidak berubah saat digambar ulang.
 */
/** `urlTransform` untuk jawaban: meloloskan `src` gambar `data:`/`file:` (K-37). */
const urlJawaban = (url: string, key: string, node: { tagName?: string }): string =>
  bersihkanUrlJawaban(url, key, node.tagName, defaultUrlTransform)

export function IsiMarkdown({
  teks,
  hidup = false,
  berkas
}: {
  teks: string
  hidup?: boolean
  /** Chat pemilik balon: folder kerjanya membatasi gambar & tautan berkas (T-081, T-082). */
  berkas?: InfoBerkasChat
}): JSX.Element {
  // Gambar yang dipisah baris kosong tetap terasa "berurutan" bagi pembaca, jadi
  // barisnya dirapatkan dulu supaya jadi satu galeri (T-081).
  const isi = rapatkanGambarBerurutan(rapikanMathBlok(teks))
  return (
    <KonteksBerkas.Provider value={berkas}>
      <KonteksHidup.Provider value={hidup}>
        <div className="chat-md">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex, [rehypeHighlight, { detect: false, ignoreMissing: true }]]}
            components={BAGIAN}
            urlTransform={urlJawaban}
          >
            {hidup ? rapikanSetengahJadi(isi) : isi}
          </ReactMarkdown>
        </div>
      </KonteksHidup.Provider>
    </KonteksBerkas.Provider>
  )
}
