import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import type { Node, Sesi } from '@shared/tipe'
import { GarisSambung } from './GarisSambung'
import { KartuNode } from './KartuNode'
import { bangunPohon, LABEL_STATUS, ratakanKartu, WARNA_STATUS, type Kartu } from './pohon'
import { susunTataLetak, type TataLetak } from './tata-letak'
import './kanvas.css'

/** Posisi kamera: geseran dunia + skala. Geser/zoom manual menyusul di T-021. */
interface Kamera {
  x: number
  y: number
  k: number
}

const URUTAN_LEGEND = ['butuh_kamu', 'kendala', 'jalan', 'nunggu', 'beres'] as const

/** Pas kamera ke isi pohon, langsung tanpa animasi (animasi kamera ada di T-022). */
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
    () => (nodeSemua ? bangunPohon(nodeSemua, sesiSemua) : []),
    [nodeSemua, sesiSemua]
  )
  const tata = useMemo(() => (nodeSemua ? susunTataLetak(hutan) : null), [nodeSemua, hutan])
  const kartuPerId = useMemo(() => new Map(ratakanKartu(hutan).map((k) => [k.node.id, k])), [hutan])
  const kosong = nodeSemua !== null && tata !== null && tata.kotak.size === 0

  useEffect(() => {
    const el = elLayar.current
    if (!el) return
    setKamera(pasLayar(tata, el.clientWidth, el.clientHeight))
  }, [tata])

  useEffect(() => {
    const saatResize = (): void => {
      const el = elLayar.current
      if (!el) return
      setKamera(pasLayar(tata, el.clientWidth, el.clientHeight))
    }
    window.addEventListener('resize', saatResize)
    return () => window.removeEventListener('resize', saatResize)
  }, [tata])

  return (
    <div
      className="kan-akhir"
      ref={elLayar}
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
              <GarisSambung tata={tata} />
              {[...tata.kotak].map(([id, kotak]) => {
                const kartu: Kartu | undefined = kartuPerId.get(id)
                return kartu ? <KartuNode key={id} kartu={kartu} kotak={kotak} /> : null
              })}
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
  )
}
