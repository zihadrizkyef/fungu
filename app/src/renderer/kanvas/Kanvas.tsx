import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type MouseEvent,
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
import { bulatkanGeser, hitungGeser, lewatAmbang, terapkanGeser, type Geser } from './seret-node'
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
  /** Seret node: posisi awal mouse + offset awal; `bergerak` baru true setelah lewat ambang. */
  const seretNode = useRef<{
    pointer: number
    id: number
    x: number
    y: number
    awal: Geser
    bergerak: boolean
  } | null>(null)
  /** Offset yang sedang diseret (belum disimpan); menimpa `geser_x/y` dari DB. */
  const [geserLokal, setGeserLokal] = useState<ReadonlyMap<number, Geser>>(new Map())
  const [menyeretNode, setMenyeretNode] = useState(false)
  /** True sesaat setelah seret node, supaya klik susulan dari lepas mouse ditelan. */
  const baruSeretNode = useRef(false)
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
  const lipatGrup = useCallback(async (grupId: number, lipat: boolean): Promise<void> => {
    try {
      const baru = await window.fungu.node.ubah(grupId, { dilipat: lipat ? 1 : 0 })
      setNodeSemua((lama) => lama && lama.map((n) => (n.id === grupId ? baru : n)))
    } catch (err) {
      console.error('Gagal melipat grup', err)
    }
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

  /** Grup yang sedang "dimasuki" (T-025); null = tampilkan semua akar. */
  const [tampilId, setTampilId] = useState<number | null>(null)

  const hutanPenuh = useMemo(
    () => (nodeSemua ? bangunPohon(nodeSemua, sesiSemua) : []),
    [nodeSemua, sesiSemua]
  )
  /** Kartu grup yang dimasuki; null kalau tidak ada (atau sudah hilang/diarsip). */
  const kartuTampil = useMemo(
    () =>
      tampilId === null
        ? null
        : (ratakanKartu(hutanPenuh).find((k) => k.node.id === tampilId && !k.node.diarsip) ?? null),
    [hutanPenuh, tampilId]
  )
  const hutan = useMemo(
    () =>
      terapkanAturanTampil(
        // Grup yang dimasuki jadi akar tampilan: tidak bisa dilipat, tanpa induk.
        kartuTampil
          ? [{ ...kartuTampil, node: { ...kartuTampil.node, parent_id: null, dilipat: 0 } }]
          : hutanPenuh
      ),
    [hutanPenuh, kartuTampil]
  )
  /** Jalur dari akar sampai grup yang dimasuki, untuk breadcrumb. */
  const jejak = useMemo(() => {
    const per = new Map((nodeSemua ?? []).map((n) => [n.id, n]))
    const hasil: Node[] = []
    for (let i = kartuTampil ? kartuTampil.node.id : null; i !== null;) {
      const n = per.get(i)
      if (!n) break
      hasil.unshift(n)
      i = n.parent_id
    }
    return hasil
  }, [nodeSemua, kartuTampil])
  const masukGrup = useCallback((id: number | null): void => {
    setTampilId(id)
    setPanel(null)
  }, [])
  const tataDasar = useMemo(() => (nodeSemua ? susunTataLetak(hutan) : null), [nodeSemua, hutan])
  const kartuPerId = useMemo(() => new Map(ratakanKartu(hutan).map((k) => [k.node.id, k])), [hutan])
  const tata = useMemo(() => {
    if (!tataDasar) return null
    const offset = new Map<number, Geser>()
    for (const [id, kartu] of kartuPerId) {
      if (kartu.node.geser_x || kartu.node.geser_y) {
        offset.set(id, { x: kartu.node.geser_x, y: kartu.node.geser_y })
      }
    }
    for (const [id, g] of geserLokal) offset.set(id, g)
    return terapkanGeser(tataDasar, offset)
  }, [tataDasar, kartuPerId, geserLokal])
  const kosong = nodeSemua !== null && tata !== null && tata.kotak.size === 0

  // Kamera pas-layar mengikuti ukuran tata letak dasar, bukan offset seret, jadi menyeret
  // atau menyimpan posisi node tidak menarik kamera kembali.
  const tataDasarRef = useRef(tataDasar)
  tataDasarRef.current = tataDasar
  const kunciUkuran = tataDasar
    ? `${tataDasar.lebar}|${tataDasar.tinggi}|${tataDasar.kotak.size}`
    : null
  useEffect(() => {
    const el = elLayar.current
    const dasar = tataDasarRef.current
    if (!el) return
    const kam = pasLayar(dasar, el.clientWidth, el.clientHeight)
    // Pas pertama langsung; perubahan pohon sesudahnya dianimasikan.
    if (!sudahPas.current && dasar) {
      sudahPas.current = true
      kameraRef.current = kam
      setKamera(kam)
    } else animasikanKamera(kam)
  }, [kunciUkuran, kartuTampil?.node.id])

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
    const sasaran = e.target as HTMLElement
    if (sasaran.closest('.kan-legend, .kan-crumbs')) return
    const elNode = sasaran.closest<HTMLElement>('.kan-node')
    if (elNode) {
      // Hanya kartu grup/chat yang bisa diseret; kartu "+N" dan chip `✓ N` tetap klik biasa.
      const id = Number(elNode.dataset.nodeId)
      if (
        e.button !== 0 ||
        !Number.isFinite(id) ||
        sasaran.closest('.kan-chip-beres') ||
        sasaran.closest('.kan-tog')
      ) {
        return
      }
      const kartu = kartuPerId.get(id)
      if (!kartu) return
      batalkanTween()
      seretNode.current = {
        pointer: e.pointerId,
        id,
        x: e.clientX,
        y: e.clientY,
        awal: { x: kartu.node.geser_x, y: kartu.node.geser_y },
        bergerak: false
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    batalkanTween()
    seret.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    setMenyeret(true)
  }
  const saatGerak = (e: PointerEvent<HTMLDivElement>): void => {
    const n = seretNode.current
    if (n && n.pointer === e.pointerId) {
      const dx = e.clientX - n.x
      const dy = e.clientY - n.y
      if (!n.bergerak) {
        if (!lewatAmbang(dx, dy)) return
        n.bergerak = true
        setMenyeretNode(true)
      }
      // Langsung mengikuti mouse tanpa tween (K-09).
      setGeserLokal(new Map([[n.id, hitungGeser(n.awal, dx, dy, kameraRef.current.k)]]))
      return
    }
    const s = seret.current
    if (!s || s.id !== e.pointerId) return
    setKameraLangsung(geser(kameraRef.current, e.clientX - s.x, e.clientY - s.y))
    s.x = e.clientX
    s.y = e.clientY
  }
  const simpanGeser = async (id: number, g: Geser): Promise<void> => {
    try {
      const baru = await window.fungu.node.ubah(id, { geser_x: g.x, geser_y: g.y })
      setNodeSemua((lama) => lama && lama.map((n) => (n.id === id ? baru : n)))
    } catch (err) {
      console.error('Gagal menyimpan posisi node', err)
    } finally {
      setGeserLokal(new Map())
    }
  }
  const saatLepas = (e: PointerEvent<HTMLDivElement>): void => {
    const n = seretNode.current
    if (n && n.pointer === e.pointerId) {
      seretNode.current = null
      setMenyeretNode(false)
      if (!n.bergerak) return
      baruSeretNode.current = true
      if (e.type === 'pointercancel') setGeserLokal(new Map())
      else {
        const g = hitungGeser(n.awal, e.clientX - n.x, e.clientY - n.y, kameraRef.current.k)
        void simpanGeser(n.id, bulatkanGeser(g))
      }
      return
    }
    if (seret.current?.id !== e.pointerId) return
    seret.current = null
    setMenyeret(false)
  }
  /** Klik 2× pada kartu grup: masuk ke grup itu. */
  const saatKlikDua = (e: MouseEvent<HTMLDivElement>): void => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.kan-node.kan-grup')
    if (!el || (e.target as HTMLElement).closest('.kan-tog, .kan-chip-beres')) return
    const id = Number(el.dataset.nodeId)
    if (Number.isFinite(id) && id !== kartuTampil?.node.id) masukGrup(id)
  }
  /** Klik yang menyusul seret node tidak boleh membuka panel dsb. */
  const telanKlikSetelahSeret = (e: MouseEvent<HTMLDivElement>): void => {
    if (!baruSeretNode.current) return
    baruSeretNode.current = false
    e.stopPropagation()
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
              <KartuNode
                key={id}
                kartu={kartu}
                kotak={kotak}
                onBukaDaftar={bukaDaftar}
                onLipat={lipatGrup}
              />
            ) : null
          })}
        </>
      ),
    [tata, kartuPerId, bukaDaftar, lipatGrup]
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
        className={`kan-akhir${menyeret ? ' menyeret' : ''}${menyeretNode ? ' menyeret-node' : ''}`}
        ref={elLayar}
        onPointerDown={saatTekan}
        onPointerMove={saatGerak}
        onPointerUp={saatLepas}
        onPointerCancel={saatLepas}
        onClickCapture={telanKlikSetelahSeret}
        onDoubleClick={saatKlikDua}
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
              <nav className="kan-crumbs" aria-label="Lokasi">
                <button type="button" onClick={() => masukGrup(null)}>
                  🍄 Semua
                </button>
                {jejak.map((n, i) => (
                  <span key={n.id}>
                    <span className="kan-crumb-pisah">›</span>
                    <button
                      type="button"
                      disabled={i === jejak.length - 1}
                      onClick={() => masukGrup(n.id)}
                    >
                      {n.ikon ?? '📁'} {n.nama}
                    </button>
                  </span>
                ))}
              </nav>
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
