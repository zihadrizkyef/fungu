import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type PointerEvent
} from 'react'
import type { Node, Sesi, TabDaftarChat } from '@shared/tipe'
import { campurKamera, DURASI_MS, easeInOut, kemajuan, samaKamera } from './animasi'
import { GarisSambung } from './GarisSambung'
import { geser, terapkanRoda, type Kamera } from './gestur'
import { KartuNode } from './KartuNode'
import { PanelDaftarChat } from './PanelDaftarChat'
import { terapkanAturanTampil } from './aturan-tampil'
import { bangunPohon, LABEL_STATUS, ratakanKartu, WARNA_STATUS, type Kartu } from './pohon'
import { susunTataLetak, type TataLetak } from './tata-letak'
import './kanvas.css'

const URUTAN_LEGEND = ['butuh_kamu', 'kendala', 'jalan', 'nunggu', 'beres'] as const

/** True kalau sistem minta gerak dikurangi. */
const kurangiGerak = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Kamera yang pas dengan isi pohon. */
function pasLayar(tata: TataLetak | null, W: number, H: number): Kamera {
  if (!tata || tata.kotak.size === 0 || tata.lebar === 0) return { x: 0, y: 0, k: 1 }
  const k = Math.min(1.1, (W - 100) / tata.lebar, (H - 120) / tata.tinggi)
  return {
    x: (W - tata.lebar * k) / 2,
    y: (H - tata.tinggi * k) / 2 - 10,
    k
  }
}

/** Kanvas node tree: memuat pohon & sesi dari DB lewat `window.fungu`, lalu menggambarnya. */
export default function Kanvas(): JSX.Element {
  const [nodeSemua, setNodeSemua] = useState<Node[] | null>(null)
  const [sesiSemua, setSesiSemua] = useState<Sesi[]>([])
  const [kamera, setKamera] = useState<Kamera>({ x: 0, y: 0, k: 1 })
  const elLayar = useRef<HTMLDivElement>(null)
  /** Kamera terbaru; gestur menulis ke sini dulu, lalu satu kali per frame ke state. */
  const kameraRef = useRef<Kamera>(kamera)
  const frame = useRef(0)
  const seret = useRef<{ id: number; x: number; y: number } | null>(null)
  const [menyeret, setMenyeret] = useState(false)
  /** Panel "Semua chat di grup". `buka` terpisah dari keberadaan supaya lebarnya bisa dianimasikan. */
  const [panel, setPanel] = useState<{ grupId: number; tab: TabDaftarChat; buka: boolean } | null>(
    null
  )

  const tween = useRef(0)
  const sudahPas = useRef(false)

  const batalkanTween = (): void => {
    cancelAnimationFrame(tween.current)
    tween.current = 0
  }

  /** Gerakkan kamera ke `ke` dengan easing (K-09). Gestur memanggil `setKameraLangsung`, bukan ini. */
  const animasikanKamera = (ke: Kamera): void => {
    batalkanTween()
    const dari = kameraRef.current
    if (kurangiGerak() || samaKamera(dari, ke)) {
      kameraRef.current = ke
      setKamera(ke)
      return
    }
    const mulai = performance.now()
    const langkah = (now: number): void => {
      const t = kemajuan(now - mulai, DURASI_MS)
      const kam = t >= 1 ? ke : campurKamera(dari, ke, easeInOut(t))
      kameraRef.current = kam
      setKamera(kam)
      tween.current = t < 1 ? requestAnimationFrame(langkah) : 0
    }
    tween.current = requestAnimationFrame(langkah)
  }

  const setKameraLangsung = (kam: Kamera): void => {
    batalkanTween()
    kameraRef.current = kam
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      setKamera(kameraRef.current)
    })
  }

  const bukaDaftar = useCallback((grupId: number, tab: TabDaftarChat): void => {
    setPanel({ grupId, tab, buka: false })
    // Satu frame dengan lebar 0 dulu, baru dibuka, supaya transisinya terlihat.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setPanel((p) => p && { ...p, buka: true }))
    )
  }, [])
  const tutupDaftar = useCallback((): void => setPanel((p) => p && { ...p, buka: false }), [])

  // Isi panel dilepas setelah lebarnya selesai menutup.
  useEffect(() => {
    if (!panel || panel.buka) return
    const t = setTimeout(() => setPanel((p) => (p && !p.buka ? null : p)), DURASI_MS + 40)
    return () => clearTimeout(t)
  }, [panel])

  useEffect(() => {
    let batal = false
    const muat = async (): Promise<void> => {
      const [nodes, sesi] = await Promise.all([
        window.fungu.node.pohon(),
        window.fungu.sesi.daftar()
      ])
      if (!batal) {
        setNodeSemua(nodes)
        setSesiSemua(sesi)
      }
    }
    void muat()
    return () => {
      batal = true
    }
  }, [])

  const hutan = useMemo(
    () => (nodeSemua ? terapkanAturanTampil(bangunPohon(nodeSemua, sesiSemua)) : []),
    [nodeSemua, sesiSemua]
  )
  const tata = useMemo(() => (nodeSemua ? susunTataLetak(hutan) : null), [nodeSemua, hutan])
  const kartuPerId = useMemo(() => new Map(ratakanKartu(hutan).map((k) => [k.node.id, k])), [hutan])
  const kosong = nodeSemua !== null && tata !== null && tata.kotak.size === 0

  useEffect(() => {
    const el = elLayar.current
    if (!el) return
    const kam = pasLayar(tata, el.clientWidth, el.clientHeight)
    // Pas pertama langsung; perubahan pohon sesudahnya dianimasikan.
    if (!sudahPas.current && tata) {
      sudahPas.current = true
      kameraRef.current = kam
      setKamera(kam)
    } else animasikanKamera(kam)
  }, [tata])

  // Roda/trackpad: harus non-pasif supaya preventDefault menahan zoom halaman Electron.
  useEffect(() => {
    const el = elLayar.current
    if (!el) return
    const saatRoda = (e: WheelEvent): void => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      setKameraLangsung(
        terapkanRoda(kameraRef.current, {
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaMode: e.deltaMode,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          px: e.clientX - r.left,
          py: e.clientY - r.top
        })
      )
    }
    el.addEventListener('wheel', saatRoda, { passive: false })
    return () => {
      el.removeEventListener('wheel', saatRoda)
      cancelAnimationFrame(frame.current)
      frame.current = 0
      cancelAnimationFrame(tween.current)
      tween.current = 0
    }
  }, [])

  const saatTekan = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 && e.button !== 1) return
    if ((e.target as HTMLElement).closest('.kan-node, .kan-legend')) return
    batalkanTween()
    seret.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    setMenyeret(true)
  }
  const saatGerak = (e: PointerEvent<HTMLDivElement>): void => {
    const s = seret.current
    if (!s || s.id !== e.pointerId) return
    setKameraLangsung(geser(kameraRef.current, e.clientX - s.x, e.clientY - s.y))
    s.x = e.clientX
    s.y = e.clientY
  }
  const saatLepas = (e: PointerEvent<HTMLDivElement>): void => {
    if (seret.current?.id !== e.pointerId) return
    seret.current = null
    setMenyeret(false)
  }

  // Isi dunia tidak ikut dirender ulang saat kamera bergerak, hanya transform-nya.
  const isiDunia = useMemo(
    () =>
      tata && (
        <>
          <GarisSambung tata={tata} />
          {[...tata.kotak].map(([id, kotak]) => {
            const kartu: Kartu | undefined = kartuPerId.get(id)
            return kartu ? (
              <KartuNode key={id} kartu={kartu} kotak={kotak} onBukaDaftar={bukaDaftar} />
            ) : null
          })}
        </>
      ),
    [tata, kartuPerId, bukaDaftar]
  )

  const grupPanel = panel ? nodeSemua?.find((n) => n.id === panel.grupId) : undefined
  const jalurPanel = (): string => {
    const nama: string[] = []
    const per = new Map(nodeSemua?.map((n) => [n.id, n]))
    for (let i = grupPanel?.parent_id ?? null; i !== null;) {
      const n = per.get(i)
      if (!n) break
      nama.unshift(`${n.ikon ?? '📁'} ${n.nama}`)
      i = n.parent_id
    }
    return nama.join(' › ')
  }

  return (
    <div className="kan-tata">
      <div
        className={`kan-akhir${menyeret ? ' menyeret' : ''}`}
        ref={elLayar}
        onPointerDown={saatTekan}
        onPointerMove={saatGerak}
        onPointerUp={saatLepas}
        onPointerCancel={saatLepas}
        style={{
          backgroundSize: `${22 * kamera.k}px ${22 * kamera.k}px`,
          backgroundPosition: `${kamera.x}px ${kamera.y}px`
        }}
      >
        {nodeSemua === null ? null : kosong ? (
          <div className="kan-kosong">
            <div className="kan-kosong-isi">
              <span className="kan-kosong-tanda">🍄</span>
              <h2>Kanvas masih kosong</h2>
              <p>
                Mulai dengan bikin grup pertama, misalnya “Kerjaan Kantor”.
                <br />
                Tombol tambah node menyusul di task berikutnya.
              </p>
            </div>
          </div>
        ) : (
          tata && (
            <>
              <div
                className="kan-dunia"
                style={{
                  transform: `translate(${kamera.x}px, ${kamera.y}px) scale(${kamera.k})`
                }}
              >
                {isiDunia}
              </div>
              <div className="kan-legend">
                {URUTAN_LEGEND.map((s) => (
                  <span key={s}>
                    <i style={{ background: WARNA_STATUS[s] }} />
                    {LABEL_STATUS[s]}
                  </span>
                ))}
              </div>
            </>
          )
        )}
      </div>
      <aside className={`kan-panel${panel?.buka ? ' buka' : ''}`}>
        {panel && grupPanel && (
          <PanelDaftarChat
            key={panel.grupId}
            grup={grupPanel}
            jalurGrup={jalurPanel()}
            tabAwal={panel.tab}
            onTutup={tutupDaftar}
          />
        )}
      </aside>
    </div>
  )
}
