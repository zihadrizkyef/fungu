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
import type {
  HasilCari,
  JenisProvider,
  Node,
  RingkasPemakaian,
  Sesi,
  TabDaftarChat
} from '@shared/tipe'
import { campurKamera, DURASI_MS, easeInOut, kemajuan, samaKamera } from './animasi'
import { GarisSambung } from './GarisSambung'
import { geser, sesuaikanUkuran, terapkanRoda, type Kamera } from './gestur'
import { kameraUntuk, kunciKamera, teksKamera, uraiKamera } from './kamera-simpan'
import { BarAtas } from './BarAtas'
import { PaletCari } from './PaletCari'
import { DialogFolder, DialogHapus, DialogPindah } from './DialogKelola'
import { KartuNode, type KelolaKartu } from './KartuNode'
import { KotakPilih, type AksiPilih } from './KotakPilih'
import { MenuNode, type AksiMenu } from './MenuNode'
import { ToastUrungkan, type IsiToast } from './ToastUrungkan'
import { jejakUi } from '../../shared/jejak-ui'
import {
  hitungIsiChat,
  idTurunan,
  NAMA_NODE_BARU,
  namaBawaan,
  tanpaTurunan,
  type JenisNode
} from './kelola-node'
import { PanelDaftarChat } from './PanelDaftarChat'
import { PanelChat } from '../chat/PanelChat'
import { namaFolder } from '../chat/komposer'
import { labelIdChat, teksIdChat, teksUntukAgent } from '../chat/id-chat'
import { salinTeks } from '../chat/salin'
import { PanelPengaturan } from '../pengaturan/PanelPengaturan'
import { SARINGAN_AWAL, type Saringan } from './saringan'
import { terapkanAturanTampil } from './aturan-tampil'
import { hitungPunyaDraf, useDrafKanvas } from './draf-kanvas'
import {
  bangunPohon,
  cariFolder,
  LABEL_STATUS,
  ratakanKartu,
  WARNA_STATUS,
  type Kartu
} from './pohon'
import {
  bulatkanGeser,
  hitungGeser,
  lewatAmbang,
  terapkanGeser,
  yangDigeser,
  type Geser
} from './seret-node'
import { susunTataLetak, tinggiIsi, type Kotak, type TataLetak } from './tata-letak'
import { adalahSisi, ubahUkuran, type HasilUkuran, type SisiUkuran } from './ukuran-node'
import { offsetKeTitik, titikDunia } from './titik-node'
import './kanvas.css'

const URUTAN_LEGEND = ['butuh_kamu', 'kendala', 'jalan', 'nunggu', 'beres'] as const

/** True kalau sistem minta gerak dikurangi. */
const kurangiGerak = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Jeda menulis kamera ke `localStorage` setelah roda/geser berhenti (ms). */
const JEDA_SIMPAN_KAMERA_MS = 600

/** Bacaan `localStorage` kamera; penyimpanan diblokir = dianggap belum pernah digeser. */
function bacaKamera(kunci: string): string | null {
  try {
    return window.localStorage.getItem(kunci)
  } catch {
    return null
  }
}

/** Tulis kamera; gagal menyimpan bukan masalah, cukup pakai pas-layar sesi berikutnya. */
function tulisKamera(kunci: string, isi: string): void {
  try {
    window.localStorage.setItem(kunci, isi)
  } catch {
    // diblokir: tidak ada yang bisa dilakukan.
  }
}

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
/** Titik latar: saat zoom-out jarak digandakan agar tidak mepet, dan titiknya ikut mengecil. */
function gayaTitik(kamera: { x: number; y: number; k: number }): React.CSSProperties {
  let jarak = 22 * kamera.k
  while (jarak < 16) jarak *= 2
  const jari = Math.min(1.1, Math.max(0.5, 1.1 * Math.sqrt(kamera.k)))
  return {
    backgroundImage: `radial-gradient(var(--dot) ${jari}px, transparent ${jari}px)`,
    backgroundSize: `${jarak}px ${jarak}px`,
    backgroundPosition: `${kamera.x}px ${kamera.y}px`
  }
}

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
  /** Ubah ukuran kartu dengan mouse (T-092): sisi yang ditarik, kotak awal, dan hasil terakhir. */
  const ubahUkuranRef = useRef<{
    pointer: number
    id: number
    sisi: SisiUkuran
    x: number
    y: number
    awal: Kotak
    tinggiAtur: number | null
    hasil: HasilUkuran | null
  } | null>(null)
  /** Tekan terakhir di pojok kanan bawah (untuk deteksi tekan ganda = reset ukuran). */
  const tekanPojok = useRef<{ id: number; waktu: number } | null>(null)
  /** Kotak kartu yang sedang diubah ukurannya (belum disimpan); menimpa tata letak. */
  const [ukuranLokal, setUkuranLokal] = useState<{ id: number; kotak: Kotak } | null>(null)
  /** Kursor selama menarik pegangan, supaya tidak berubah jadi tangan menggenggam. */
  const [kursorUkuran, setKursorUkuran] = useState<string | null>(null)
  /** Offset yang sedang diseret (belum disimpan); menimpa `geser_x/y` dari DB. */
  const [geserLokal, setGeserLokal] = useState<ReadonlyMap<number, Geser>>(new Map())
  const [menyeretNode, setMenyeretNode] = useState(false)
  /** True sesaat setelah seret node, supaya klik susulan dari lepas mouse ditelan. */
  const baruSeretNode = useRef(false)
  /** Panel "Semua chat di grup". `buka` terpisah dari keberadaan supaya lebarnya bisa dianimasikan. */
  const [panel, setPanel] = useState<{ grupId: number; tab: TabDaftarChat; buka: boolean } | null>(
    null
  )

  /** Saringan kanvas (T-026): semua mati secara bawaan. */
  const [saring, setSaring] = useState<Saringan>(SARINGAN_AWAL)

  /** Layar "Sumber AI" (T-040) terbuka? */
  const [pengaturan, setPengaturan] = useState(false)

  /** Pengelolaan node (T-023): pilihan, isian nama, menu aksi, dialog, dan toast. */
  const [terpilihId, setTerpilihId] = useState<number | null>(null)
  const [edit, setEdit] = useState<{ id: number; baru: boolean } | null>(null)
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null)
  /** `ids` = aksi untuk banyak node (multi-select); `baru` = popup folder untuk node yang baru dibuat. */
  const [dialog, setDialog] = useState<{
    jenis: 'pindah' | 'hapus' | 'folder'
    id: number
    ids?: readonly number[]
    baru?: boolean
  } | null>(null)
  /** Chat arsip yang dibuka di panel kanan (tidak ada di pohon). */
  const [chatLuar, setChatLuar] = useState<Node | null>(null)
  /** Node yang ikut terpilih lewat Ctrl+klik (T-090); kotak aksi muncul bila ada 2 atau lebih. */
  const [dipilih, setDipilih] = useState<ReadonlySet<number>>(new Set())
  /** Jenis provider per id: chat openai_compat tanpa folder diberi peringatan (T-069). */
  const [jenisProvider, setJenisProvider] = useState<ReadonlyMap<number, JenisProvider>>(new Map())
  /** Palet pencarian Ctrl K terbuka? (T-052) */
  const [cariBuka, setCariBuka] = useState(false)
  /** Biaya, token, dan kuota (T-051); diperbarui tiap giliran agent selesai. */
  const [pemakaian, setPemakaian] = useState<RingkasPemakaian | null>(null)
  /** Folder kerja yang sudah tidak ada di disk (T-069). */
  const [folderHilang, setFolderHilang] = useState<ReadonlySet<string>>(new Set())
  const [toast, setToast] = useState<IsiToast | null>(null)
  /** Chat yang baru dibuat dari kanvas: kotak pesannya langsung difokus (T-098). */
  const [chatBaruId, setChatBaruId] = useState<number | null>(null)

  /**
   * Node baru dari klik 2× yang belum ditempatkan: pusatnya harus jatuh di titik ini
   * (koordinat dunia). Setelah offset gesernya tersimpan, dikosongkan (T-073).
   */
  const [posisiBaru, setPosisiBaru] = useState<{ id: number; x: number; y: number } | null>(null)
  /** Sekali: lewati kamera pas-layar supaya node baru tetap di bawah kursor (T-073). */
  const lewatiPas = useRef(false)

  const tween = useRef(0)
  const sudahPas = useRef(false)
  /** Naik setiap "Rapikan posisi" supaya kamera pas-layar dihitung ulang (T-066). */
  const [pasUlang, setPasUlang] = useState(0)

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
  /** Muat ulang pohon & sesi, mis. setelah chat dipulihkan dari arsip (T-067). */
  const muatUlang = useCallback(async (): Promise<void> => {
    try {
      const [nodes, sesi, provider] = await Promise.all([
        window.fungu.node.pohon(),
        window.fungu.sesi.daftar(),
        window.fungu.provider.daftar()
      ])
      setNodeSemua(nodes)
      setSesiSemua(sesi)
      setJenisProvider(new Map(provider.map((p) => [p.id, p.jenis])))
    } catch (err) {
      console.error('Gagal memuat ulang kanvas', err)
    }
  }, [])
  const lipatGrup = useCallback(async (grupId: number, lipat: boolean): Promise<void> => {
    try {
      const baru = await window.fungu.node.ubah(grupId, { dilipat: lipat ? 1 : 0 })
      setNodeSemua((lama) => lama && lama.map((n) => (n.id === grupId ? baru : n)))
    } catch (err) {
      console.error('Gagal melipat grup', err)
    }
  }, [])
  const semuaRef = useRef<Node[]>([])
  semuaRef.current = nodeSemua ?? []

  const galat = useCallback((pesan: string, err: unknown): void => {
    console.error(pesan, err)
    setToast({ teks: `${pesan}. Coba lagi.` })
  }, [])
  const gantiNode = useCallback((baru: Node): void => {
    setNodeSemua((lama) => lama && lama.map((n) => (n.id === baru.id ? baru : n)))
  }, [])
  /** Buka grup yang dilipat supaya isi barunya terlihat. */
  const bukaLipatan = useCallback(
    async (grupId: number): Promise<void> => {
      const g = semuaRef.current.find((n) => n.id === grupId)
      if (g?.dilipat) gantiNode(await window.fungu.node.ubah(grupId, { dilipat: 0 }))
    },
    [gantiNode]
  )

  /**
   * Tambah node. `titik` (koordinat dunia) dipakai node dari klik 2× di latar: kotaknya
   * ditaruh tepat di sana lewat offset geser (T-073).
   */
  const tambahNode = useCallback(
    async (indukId: number | null, jenis: JenisNode, titik?: Geser): Promise<void> => {
      try {
        if (indukId !== null) await bukaLipatan(indukId)
        const baru = await window.fungu.node.buat({
          parent_id: indukId,
          jenis,
          nama: titik && jenis === 'grup' ? NAMA_NODE_BARU : namaBawaan(jenis)
        })
        setNodeSemua((lama) => lama && [...lama, baru])
        setTerpilihId(baru.id)
        // Chat baru tidak ditanya nama: panelnya terbuka dan kursor langsung di kotak pesan.
        // Judul datang dari Claude setelah jawaban pertama (K-46, T-098).
        if (jenis === 'chat') setChatBaruId(baru.id)
        else setEdit({ id: baru.id, baru: true })
        if (titik) {
          // Kamera jangan pas-layar ulang: titik klik harus tetap di bawah kursor.
          lewatiPas.current = true
          setPosisiBaru({ id: baru.id, x: titik.x, y: titik.y })
        }
      } catch (err) {
        galat('Gagal menambah node', err)
      }
    },
    [bukaLipatan, galat]
  )

  const simpanNama = useCallback(
    async (id: number, teks: string | null): Promise<void> => {
      const baru = edit?.id === id && edit.baru
      setEdit(null)
      let node = semuaRef.current.find((n) => n.id === id)
      if (teks !== null) {
        try {
          node = await window.fungu.node.ubah(id, { nama: teks })
          gantiNode(node)
        } catch (err) {
          galat('Gagal mengganti nama', err)
          return
        }
      }
      // Grup baru wajib punya folder kerja: tanya sekarang (chat baru ikut folder induknya).
      if (baru && node?.jenis === 'grup') setDialog({ jenis: 'folder', id, baru: true })
    },
    [edit, gantiNode, galat]
  )

  const batalNama = useCallback(
    async (id: number): Promise<void> => {
      const baru = edit?.id === id && edit.baru
      setEdit(null)
      setPosisiBaru((p) => (p?.id === id ? null : p))
      if (!baru) return
      // Node yang baru dibuat dan belum diberi nama: buang lagi.
      try {
        await window.fungu.node.hapus(id)
        setNodeSemua((lama) => lama && lama.filter((n) => n.id !== id))
        setTerpilihId(null)
      } catch (err) {
        galat('Gagal membatalkan node baru', err)
      }
    },
    [edit, galat]
  )

  const arsipkanNode = useCallback(
    async (id: number): Promise<void> => {
      const node = semuaRef.current.find((n) => n.id === id)
      if (!node) return
      const turunan = idTurunan(semuaRef.current, id)
      const lepas = semuaRef.current.filter((n) => turunan.has(n.id))
      const chat = lepas.filter((n) => n.jenis === 'chat').length
      try {
        await window.fungu.node.arsip(id, true)
      } catch (err) {
        return galat('Gagal mengarsipkan', err)
      }
      setNodeSemua((lama) => lama && tanpaTurunan(lama, id))
      setTerpilihId(null)
      setToast({
        teks: `“${node.nama}” diarsipkan${node.jenis === 'grup' ? ` (${chat} chat ikut)` : ''}`,
        urungkan: () => {
          window.fungu.node
            .arsip(id, false)
            .then((pulih) =>
              setNodeSemua(
                (lama) => lama && [...lama, ...lepas.map((n) => (n.id === id ? pulih : n))]
              )
            )
            .catch((err) => galat('Gagal mengurungkan arsip', err))
        }
      })
    },
    [galat]
  )

  const pindahkanNode = useCallback(
    async (id: number, tujuanId: number): Promise<void> => {
      setDialog(null)
      try {
        await bukaLipatan(tujuanId)
        await window.fungu.node.pindah(id, tujuanId)
        // Offset seret milik induk lama tidak berlaku lagi di tempat baru.
        gantiNode(await window.fungu.node.ubah(id, { geser_x: 0, geser_y: 0 }))
        setTerpilihId(id)
      } catch (err) {
        galat('Gagal memindahkan', err)
      }
    },
    [bukaLipatan, gantiNode, galat]
  )

  const hapusNode = useCallback(
    async (id: number): Promise<void> => {
      setDialog(null)
      try {
        await window.fungu.node.hapus(id)
      } catch (err) {
        return galat('Gagal menghapus', err)
      }
      const buang = idTurunan(semuaRef.current, id)
      setNodeSemua((lama) => lama && tanpaTurunan(lama, id))
      setSesiSemua((lama) => lama.filter((s) => !buang.has(s.node_id)))
      setTerpilihId(null)
    },
    [galat]
  )

  const bintangiNode = useCallback(
    async (id: number): Promise<void> => {
      const node = semuaRef.current.find((n) => n.id === id)
      if (!node) return
      try {
        gantiNode(await window.fungu.node.ubah(id, { bintang: node.bintang ? 0 : 1 }))
      } catch (err) {
        galat('Gagal menandai bintang', err)
      }
    },
    [gantiNode, galat]
  )

  /** Kembalikan satu node ke posisi tata letaknya (T-066). */
  const resetPosisi = useCallback(
    async (id: number): Promise<void> => {
      try {
        gantiNode(await window.fungu.node.ubah(id, { geser_x: 0, geser_y: 0 }))
      } catch (err) {
        galat('Gagal mengembalikan posisi', err)
      }
    },
    [gantiNode, galat]
  )

  /** Kembalikan semua node yang pernah digeser, lalu pas-layar ulang (T-066). */
  const rapikanSemua = useCallback(async (): Promise<void> => {
    const digeser = yangDigeser(semuaRef.current)
    if (digeser.length === 0) return
    try {
      const baru = await Promise.all(
        digeser.map((n) => window.fungu.node.ubah(n.id, { geser_x: 0, geser_y: 0 }))
      )
      const per = new Map(baru.map((n) => [n.id, n]))
      setNodeSemua((lama) => lama && lama.map((n) => per.get(n.id) ?? n))
      setGeserLokal(new Map())
      // Efek kamera hanya memakai kamera tersimpan saat ganti tampilan, jadi `pasUlang`
      // tetap memaksa pas-layar lalu menyimpan hasilnya sebagai kamera tampilan ini (T-164).
      setPasUlang((v) => v + 1)
    } catch (err) {
      galat('Gagal merapikan posisi', err)
    }
  }, [galat])

  /** Muat ringkasan pemakaian saat mulai, saat jendela kembali fokus, dan tiap giliran agent selesai. */
  useEffect(() => {
    let batal = false
    let tunggu: ReturnType<typeof setTimeout> | undefined
    const muat = (): void => {
      void window.fungu.pemakaian
        .ringkas()
        .then((r) => !batal && setPemakaian(r))
        .catch((err) => console.error('Gagal memuat pemakaian', err))
    }
    muat()
    const berhenti = window.fungu.event.dengarkan((e) => {
      if (e.jenis !== 'hasil' && e.jenis !== 'kuota') return
      clearTimeout(tunggu)
      tunggu = setTimeout(muat, 400)
    })
    window.addEventListener('focus', muat)
    return () => {
      batal = true
      clearTimeout(tunggu)
      berhenti()
      window.removeEventListener('focus', muat)
    }
  }, [])

  /** Status kartu ikut berubah: tiap event utuh dari agent, baca ulang daftar sesi (ditahan sebentar). */
  useEffect(() => {
    let batal = false
    let tunggu: ReturnType<typeof setTimeout> | undefined
    const berhenti = window.fungu.event.dengarkan((e) => {
      if (e.id === null) return
      clearTimeout(tunggu)
      tunggu = setTimeout(() => {
        window.fungu.sesi
          .daftar()
          .then((sesi) => !batal && setSesiSemua(sesi))
          .catch((err) => console.error('Gagal memuat status chat', err))
      }, 300)
    })
    return () => {
      batal = true
      clearTimeout(tunggu)
      berhenti()
    }
  }, [])

  /** Judul chat otomatis dari main (T-094): hanya nama yang diambil, kolom lain tetap milik renderer. */
  useEffect(
    () =>
      window.fungu.node.dengarkanBerubah((baru) => {
        setNodeSemua(
          (lama) => lama && lama.map((n) => (n.id === baru.id ? { ...n, nama: baru.nama } : n))
        )
      }),
    []
  )

  /** Simpan folder kerja satu atau banyak node; `null` menghapus pengaturannya (T-069). */
  const simpanFolder = useCallback(
    async (ids: readonly number[], path: string | null): Promise<void> => {
      setDialog(null)
      try {
        const baru = await Promise.all(
          ids.map((id) => window.fungu.node.ubah(id, { folder_kerja: path }))
        )
        const per = new Map(baru.map((n) => [n.id, n]))
        setNodeSemua((lama) => lama && lama.map((n) => per.get(n.id) ?? n))
      } catch (err) {
        galat('Gagal menyimpan folder kerja', err)
      }
    },
    [galat]
  )

  /** Popup node baru disimpan: nama (boleh diganti) + folder, atau ikut induk bila `path` null. */
  const simpanNodeBaru = useCallback(
    async (node: Node, nama: string, path: string | null): Promise<void> => {
      setDialog(null)
      try {
        gantiNode(await window.fungu.node.ubah(node.id, { nama, folder_kerja: path }))
        setTerpilihId(node.id)
      } catch (err) {
        galat('Gagal menyimpan node baru', err)
      }
    },
    [gantiNode, galat]
  )

  /** Batal di popup node baru: node yang baru dibuat dibuang lagi. */
  const batalkanNodeBaru = useCallback(
    async (id: number): Promise<void> => {
      setDialog(null)
      setPosisiBaru((p) => (p?.id === id ? null : p))
      try {
        await window.fungu.node.hapus(id)
        setNodeSemua((lama) => lama && lama.filter((n) => n.id !== id))
        setTerpilihId(null)
      } catch (err) {
        galat('Gagal membatalkan node baru', err)
      }
    },
    [galat]
  )

  const pindahkanBanyak = useCallback(
    async (ids: readonly number[], tujuanId: number): Promise<void> => {
      for (const id of ids) await pindahkanNode(id, tujuanId)
      setDipilih(new Set())
    },
    [pindahkanNode]
  )

  const hapusBanyak = useCallback(
    async (ids: readonly number[]): Promise<void> => {
      for (const id of ids) await hapusNode(id)
      setDipilih(new Set())
    },
    [hapusNode]
  )

  /** Cek folder kerja yang dipakai: yang sudah hilang dari disk ditandai di kartu. */
  const daftarFolder = useMemo(
    () => [
      ...new Set((nodeSemua ?? []).map((n) => n.folder_kerja).filter((f): f is string => !!f))
    ],
    [nodeSemua]
  )
  useEffect(() => {
    let batal = false
    const periksa = (): void => {
      if (daftarFolder.length === 0) return setFolderHilang((l) => (l.size ? new Set() : l))
      void window.fungu.folder
        .ada(daftarFolder)
        .then((ada) => {
          if (batal) return
          const punya = new Set(ada)
          setFolderHilang(new Set(daftarFolder.filter((f) => !punya.has(f))))
        })
        .catch((err) => console.error('Gagal memeriksa folder kerja', err))
    }
    periksa()
    window.addEventListener('focus', periksa)
    return () => {
      batal = true
      window.removeEventListener('focus', periksa)
    }
  }, [daftarFolder])

  /** Tandai chat beres. Hanya chat yang sudah punya sesi (sudah pernah dipakai) yang bisa. */
  const tandaiBeres = useCallback(
    async (ids: readonly number[]): Promise<void> => {
      const punya = new Set(sesiSemua.map((x) => x.node_id))
      const sasaran = ids.filter(
        (id) => punya.has(id) && semuaRef.current.find((n) => n.id === id)?.jenis === 'chat'
      )
      if (sasaran.length === 0) {
        // Rinci tiap id yang diminta: ada di daftar sesi? ada di pohon? jenisnya?
        for (const id of ids)
          jejakUi('beres-ditolak', id, {
            adaDiSesi: punya.has(id),
            jenisNode: semuaRef.current.find((n) => n.id === id)?.jenis ?? null,
            sesiDimuat: sesiSemua.length,
            nodeDimuat: semuaRef.current.length
          })
        return setToast({ teks: 'Belum ada chat yang bisa ditandai beres.' })
      }
      try {
        const baru = await Promise.all(
          sasaran.map((id) => window.fungu.sesi.ubah(id, { status: 'beres' }))
        )
        const per = new Map(baru.map((x) => [x.node_id, x]))
        setSesiSemua((lama) => lama.map((x) => per.get(x.node_id) ?? x))
        setToast({ teks: `${sasaran.length} chat ditandai beres` })
      } catch (err) {
        galat('Gagal menandai beres', err)
      }
    },
    [sesiSemua, galat]
  )

  /** Aksi dari kotak multi-select (T-090). */
  const aksiPilihan = useCallback(
    async (aksi: AksiPilih): Promise<void> => {
      const semua = semuaRef.current
      const ids = [...dipilih].filter((id) => semua.some((n) => n.id === id))
      if (aksi === 'batal') return setDipilih(new Set())
      if (ids.length === 0) return
      // Node yang induknya ikut terpilih tidak diproses sendiri: ia ikut induknya.
      const puncak = ids.filter((id) => {
        let p = semua.find((n) => n.id === id)?.parent_id ?? null
        while (p !== null) {
          if (ids.includes(p)) return false
          p = semua.find((n) => n.id === p)?.parent_id ?? null
        }
        return true
      })
      const grup = ids.filter((id) => semua.find((n) => n.id === id)?.jenis === 'grup')
      const ganti = (baru: Node[]): void => {
        const per = new Map(baru.map((n) => [n.id, n]))
        setNodeSemua((lama) => lama && lama.map((n) => per.get(n.id) ?? n))
      }
      try {
        if (aksi === 'beres') return await tandaiBeres(ids)
        if (aksi === 'bintang') {
          const semuaBerbintang = ids.every((id) => semua.find((n) => n.id === id)?.bintang)
          ganti(
            await Promise.all(
              ids.map((id) => window.fungu.node.ubah(id, { bintang: semuaBerbintang ? 0 : 1 }))
            )
          )
        } else if (aksi === 'lipat') {
          ganti(await Promise.all(grup.map((id) => window.fungu.node.ubah(id, { dilipat: 1 }))))
        } else if (aksi === 'pindah') setDialog({ jenis: 'pindah', id: puncak[0], ids: puncak })
        else if (aksi === 'folder' && grup.length > 0)
          setDialog({ jenis: 'folder', id: grup[0], ids: grup })
        else if (aksi === 'hapus') setDialog({ jenis: 'hapus', id: puncak[0], ids: puncak })
        else if (aksi === 'arsip') {
          const lepas = semua.filter((n) => puncak.some((p) => idTurunan(semua, p).has(n.id)))
          await Promise.all(puncak.map((id) => window.fungu.node.arsip(id, true)))
          setNodeSemua((lama) => lama && lama.filter((n) => !lepas.some((l) => l.id === n.id)))
          setDipilih(new Set())
          setToast({
            teks: `${puncak.length} node diarsipkan`,
            urungkan: () => {
              Promise.all(puncak.map((id) => window.fungu.node.arsip(id, false)))
                .then((pulih) => {
                  const per = new Map(pulih.map((n) => [n.id, n]))
                  setNodeSemua((lama) => lama && [...lama, ...lepas.map((n) => per.get(n.id) ?? n)])
                })
                .catch((err) => galat('Gagal mengurungkan arsip', err))
            }
          })
        }
      } catch (err) {
        galat('Aksi untuk node terpilih gagal', err)
      }
    },
    [dipilih, tandaiBeres, galat]
  )

  const jalankanAksi = (id: number, aksi: AksiMenu): void => {
    setMenu(null)
    setTerpilihId(id)
    switch (aksi) {
      case 'reset-posisi':
        return void resetPosisi(id)
      case 'tambah-chat':
        return void tambahNode(id, 'chat')
      case 'tambah-grup':
        return void tambahNode(id, 'grup')
      case 'ganti-nama':
        return setEdit({ id, baru: false })
      case 'pindah':
        return setDialog({ jenis: 'pindah', id })
      case 'atur-folder':
        return setDialog({ jenis: 'folder', id })
      case 'bintang':
        return void bintangiNode(id)
      case 'salin-id':
        return void salinIdChat(id, false)
      case 'salin-agent':
        return void salinIdChat(id, true)
      case 'arsip':
        return void arsipkanNode(id)
      case 'hapus':
        return setDialog({ jenis: 'hapus', id })
    }
  }

  /** Salin ID chat (atau kalimat siap tempel untuk agent) ke clipboard dan beri kabar (T-096). */
  const salinIdChat = async (id: number, untukAgent: boolean): Promise<void> => {
    const n = nodeSemua?.find((x) => x.id === id)
    if (!n) return
    const teks = untukAgent ? teksUntukAgent(n.id, n.nama) : teksIdChat(n.id)
    const berhasil = await salinTeks(teks)
    setToast({
      teks: !berhasil
        ? 'Tidak bisa menyalin ke clipboard.'
        : untukAgent
          ? `Tersalin untuk agent: ${teks}`
          : `ID chat ${labelIdChat(n.id)} tersalin`
    })
  }

  // Pintasan keyboard: F2 ganti nama, Del arsipkan, Esc lepas pilihan.
  useEffect(() => {
    const saatKunci = (e: KeyboardEvent): void => {
      if (edit || menu || dialog || cariBuka) return
      const sasaran = e.target as HTMLElement
      if (sasaran.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'Escape') {
        setTerpilihId(null)
        setDipilih(new Set())
      }
      if (dipilih.size >= 2 && e.key === 'Delete') {
        e.preventDefault()
        void aksiPilihan('arsip')
        return
      }
      if (terpilihId === null) return
      if (e.key === 'F2') {
        e.preventDefault()
        setEdit({ id: terpilihId, baru: false })
      } else if (e.key === 'Delete') {
        e.preventDefault()
        void arsipkanNode(terpilihId)
      }
    }
    window.addEventListener('keydown', saatKunci)
    return () => window.removeEventListener('keydown', saatKunci)
  }, [edit, menu, dialog, cariBuka, terpilihId, arsipkanNode, dipilih, aksiPilihan])

  // Ctrl K membuka atau menutup pencarian cepat, di mana pun fokusnya (T-052).
  useEffect(() => {
    const saatKunci = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCariBuka((b) => !b)
      }
    }
    window.addEventListener('keydown', saatKunci)
    return () => window.removeEventListener('keydown', saatKunci)
  }, [])

  const tutupMenu = useCallback((): void => setMenu(null), [])
  const tutupToast = useCallback((): void => setToast(null), [])
  // Teks toast ikut dicatat supaya laporan "muncul toast …" bisa dilacak dari log (T-111).
  useEffect(() => {
    if (toast) jejakUi('toast', null, toast.teks)
  }, [toast])
  const nodeMenu = menu ? nodeSemua?.find((n) => n.id === menu.id) : undefined
  const nodeDialog = dialog ? nodeSemua?.find((n) => n.id === dialog.id) : undefined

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
      const [nodes, sesi, provider] = await Promise.all([
        window.fungu.node.pohon(),
        window.fungu.sesi.daftar(),
        window.fungu.provider.daftar()
      ])
      if (!batal) {
        setNodeSemua(nodes)
        setSesiSemua(sesi)
        setJenisProvider(new Map(provider.map((p) => [p.id, p.jenis])))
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
    () => (nodeSemua ? bangunPohon(nodeSemua, sesiSemua, jenisProvider, pemakaian?.perNode) : []),
    [nodeSemua, sesiSemua, jenisProvider, pemakaian]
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
          : hutanPenuh,
        {
          paksa: edit?.id ?? null,
          tampilkanBeres: saring.beres,
          fokus: saring.fokus,
          hanyaButuhKamu: saring.perlu
        }
      ),
    [hutanPenuh, kartuTampil, edit?.id, saring]
  )
  /** Jumlah chat `butuh_kamu` yang belum diarsip, untuk chip kanan atas (T-026). */
  const butuhKamu = useMemo(
    () =>
      ratakanKartu(hutanPenuh).filter((k) => !k.node.diarsip && k.status === 'butuh_kamu').length,
    [hutanPenuh]
  )
  /** Draf belum terkirim per chat (T-161): dibaca dari localStorage yang sama dengan komposer. */
  const draf = useDrafKanvas()
  const punyaDraf = useMemo(
    () => hitungPunyaDraf(nodeSemua ?? [], new Set(draf.keys())),
    [nodeSemua, draf]
  )
  /** Ada node yang posisinya pernah digeser? Menyalakan tombol "Rapikan posisi" (T-066). */
  const adaGeser = useMemo(() => yangDigeser(nodeSemua ?? []).length > 0, [nodeSemua])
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
    const hasil = terapkanGeser(tataDasar, offset)
    // Kartu yang sedang ditarik ukurannya mengikuti mouse; anak-anaknya baru bergeser setelah disimpan.
    if (ukuranLokal) {
      const kotak = new Map(hasil.kotak)
      kotak.set(ukuranLokal.id, ukuranLokal.kotak)
      return { ...hasil, kotak }
    }
    // Node dari klik 2× tampil di titik klik sejak frame pertama, sebelum offsetnya tersimpan.
    const kotakBaru = posisiBaru ? hasil.kotak.get(posisiBaru.id) : undefined
    if (!posisiBaru || !kotakBaru) return hasil
    const kotak = new Map(hasil.kotak)
    kotak.set(posisiBaru.id, {
      ...kotakBaru,
      x: posisiBaru.x - kotakBaru.w / 2,
      y: posisiBaru.y - kotakBaru.h / 2
    })
    return { ...hasil, kotak }
  }, [tataDasar, kartuPerId, geserLokal, posisiBaru, ukuranLokal])
  const kosong = nodeSemua !== null && tata !== null && tata.kotak.size === 0
  /** Ada saringan aktif (T-026), supaya keadaan kosong bisa membedakan sebabnya. */
  const adaSaringan = saring.fokus || saring.beres || saring.perlu

  // Kamera pas-layar mengikuti ukuran tata letak dasar, bukan offset seret, jadi menyeret
  // atau menyimpan posisi node tidak menarik kamera kembali.
  const tataDasarRef = useRef(tataDasar)
  tataDasarRef.current = tataDasar
  const kunciUkuran = tataDasar
    ? `${tataDasar.lebar}|${tataDasar.tinggi}|${tataDasar.kotak.size}`
    : null
  /** Tampilan yang kameranya sudah dipulihkan; ganti tampilan = pulihkan kamera tampilan itu. */
  const tampilKamera = useRef<number | null | undefined>(undefined)
  useEffect(() => {
    const el = elLayar.current
    const dasar = tataDasarRef.current
    if (!el) return
    // Node dari klik 2× sudah ditaruh di bawah kursor: jangan geser kamera (T-073).
    if (lewatiPas.current) {
      lewatiPas.current = false
      return
    }
    // Kamera terakhir tampilan ini dipakai lagi saat aplikasi dibuka atau saat masuk/keluar
    // grup (T-164). Kalau belum pernah digeser, jatuh ke pas-layar seperti biasa.
    const masukTampilan = tampilKamera.current !== tampilId
    tampilKamera.current = tampilId
    if (masukTampilan) {
      const tersimpan = uraiKamera(bacaKamera(kunciKamera(tampilId)))
      if (tersimpan) {
        const kam = kameraUntuk(tersimpan, { w: el.clientWidth, h: el.clientHeight })
        sudahPas.current = true
        animasikanKamera(kam)
        return
      }
    }
    const kam = pasLayar(dasar, el.clientWidth, el.clientHeight)
    // Pas pertama langsung; perubahan pohon sesudahnya dianimasikan.
    if (!sudahPas.current && dasar) {
      sudahPas.current = true
      kameraRef.current = kam
      setKamera(kam)
    } else animasikanKamera(kam)
  }, [kunciUkuran, kartuTampil?.node.id, pasUlang, tampilId])

  // Simpan kamera setelah gestur berhenti, per tampilan (T-164). Ditunda sebentar supaya
  // tidak menulis `localStorage` puluhan kali saat roda diputar.
  useEffect(() => {
    const el = elLayar.current
    if (!el) return
    const kunci = kunciKamera(tampilId)
    const pewaktu = window.setTimeout(() => {
      // Sebelum pas-layar pertama selesai, kamera masih bawaan: jangan ikut disimpan.
      if (!sudahPas.current) return
      const kam = kameraRef.current
      tulisKamera(
        kunci,
        teksKamera({ x: kam.x, y: kam.y, k: kam.k, w: el.clientWidth, h: el.clientHeight })
      )
    }, JEDA_SIMPAN_KAMERA_MS)
    return () => window.clearTimeout(pewaktu)
  }, [kamera, tampilId])

  /** Simpan offset geser node baru supaya pusatnya tepat di titik klik (T-073). */
  useEffect(() => {
    if (!posisiBaru || !tataDasar) return
    const kotak = tataDasar.kotak.get(posisiBaru.id)
    if (!kotak) return
    const g = bulatkanGeser(offsetKeTitik(kotak, posisiBaru))
    let batal = false
    void window.fungu.node
      .ubah(posisiBaru.id, { geser_x: g.x, geser_y: g.y })
      .then((baru) => {
        if (batal) return
        gantiNode(baru)
        // Offset sudah ada di state: penempatan sementara tidak perlu lagi.
        setPosisiBaru(null)
      })
      .catch((err) => !batal && galat('Gagal menaruh node di titik klik', err))
    return () => {
      batal = true
    }
  }, [posisiBaru, tataDasar, gantiNode, galat])

  // Panel chat membuka/ditarik atau jendela berubah ukuran: layar kanvas ikut menyempit, jadi
  // kamera digeser supaya titik tengah layar tetap sama dan isi tidak tertutup panel (T-100).
  // Langsung per frame tanpa tween: lebar panel sudah dianimasikan CSS, ditarik = ikut mouse (K-09).
  useEffect(() => {
    const el = elLayar.current
    if (!el) return
    let lama = { w: el.clientWidth, h: el.clientHeight }
    const pengamat = new ResizeObserver(() => {
      const baru = { w: el.clientWidth, h: el.clientHeight }
      if (baru.w === lama.w && baru.h === lama.h) return
      const kam = sesuaikanUkuran(kameraRef.current, lama, baru)
      lama = baru
      kameraRef.current = kam
      setKamera(kam)
    })
    pengamat.observe(el)
    return () => pengamat.disconnect()
  }, [])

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
    if (
      sasaran.closest(
        '.kan-legend, .kan-ctl, .kan-aksi-kartu, .kan-aksi-pilih, .kan-more, .kan-edit, .kan-mulai'
      )
    )
      return
    const rz = sasaran.closest<HTMLElement>('.kan-rz')
    if (rz && e.button === 0) {
      const id = Number(rz.closest<HTMLElement>('.kan-node')?.dataset.nodeId)
      const sisi = rz.dataset.sisi
      const kotak = tata?.kotak.get(id)
      const kartu = kartuPerId.get(id)
      if (!Number.isFinite(id) || !adalahSisi(sisi) || !kotak || !kartu) return
      // Tekan dua kali cepat di pojok kanan bawah = ukuran awal. `dblclick` tidak bisa dipakai karena
      // pointer sudah ditangkap kanvas (targetnya bukan pegangan lagi).
      const sekarang = performance.now()
      const lalu = tekanPojok.current
      tekanPojok.current = sisi === 'se' ? { id, waktu: sekarang } : null
      if (sisi === 'se' && lalu && lalu.id === id && sekarang - lalu.waktu < 400) {
        tekanPojok.current = null
        void resetUkuran(id)
        return
      }
      batalkanTween()
      ubahUkuranRef.current = {
        pointer: e.pointerId,
        id,
        sisi,
        x: e.clientX,
        y: e.clientY,
        awal: kotak,
        tinggiAtur: kartu.node.tinggi,
        hasil: null
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      setMenyeretNode(true) // matikan transisi selama menarik
      setKursorUkuran(getComputedStyle(rz).cursor)
      e.preventDefault()
      return
    }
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
      // Pointer baru ditangkap setelah melewati ambang seret (di `saatGerak`). Kalau ditangkap
      // sejak menekan, klik dialihkan ke kanvas dan kartu tidak pernah menerima `onClick`.
      return
    }
    batalkanTween()
    seret.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    setMenyeret(true)
  }
  const saatGerak = (e: PointerEvent<HTMLDivElement>): void => {
    const u = ubahUkuranRef.current
    if (u && u.pointer === e.pointerId) {
      const kartu = kartuPerId.get(u.id)
      if (!kartu) return
      const k = kameraRef.current.k
      const hasil = ubahUkuran(
        u.awal,
        u.sisi,
        (e.clientX - u.x) / k,
        (e.clientY - u.y) / k,
        u.tinggiAtur,
        (w) => tinggiIsi(kartu, w)
      )
      u.hasil = hasil
      setUkuranLokal({ id: u.id, kotak: hasil.kotak })
      return
    }
    const n = seretNode.current
    if (n && n.pointer === e.pointerId) {
      const dx = e.clientX - n.x
      const dy = e.clientY - n.y
      if (!n.bergerak) {
        if (!lewatAmbang(dx, dy)) return
        n.bergerak = true
        e.currentTarget.setPointerCapture(e.pointerId)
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
  /** Simpan ukuran kartu; posisi kiri-atas dijaga lewat mekanisme penempatan node baru (T-073). */
  const simpanUkuran = async (id: number, hasil: HasilUkuran): Promise<void> => {
    const { kotak } = hasil
    try {
      const baru = await window.fungu.node.ubah(id, { lebar: kotak.w, tinggi: hasil.tinggi })
      lewatiPas.current = true
      gantiNode(baru)
      setPosisiBaru({ id, x: kotak.x + kotak.w / 2, y: kotak.y + kotak.h / 2 })
    } catch (err) {
      galat('Gagal menyimpan ukuran node', err)
    } finally {
      setUkuranLokal(null)
    }
  }
  /** Klik 2× pojok kanan bawah: kembali ke ukuran awal. */
  const resetUkuran = async (id: number): Promise<void> => {
    try {
      gantiNode(await window.fungu.node.ubah(id, { lebar: null, tinggi: null }))
    } catch (err) {
      galat('Gagal mengembalikan ukuran', err)
    }
  }
  const saatLepas = (e: PointerEvent<HTMLDivElement>): void => {
    const u = ubahUkuranRef.current
    if (u && u.pointer === e.pointerId) {
      ubahUkuranRef.current = null
      setMenyeretNode(false)
      setKursorUkuran(null)
      if (e.type === 'pointercancel' || !u.hasil) return setUkuranLokal(null)
      baruSeretNode.current = true // klik susulan jangan melepas pilihan
      void simpanUkuran(u.id, u.hasil)
      return
    }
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
  /**
   * Klik 2× pada kartu grup: bikin chat di dalamnya (T-090; masuk ke grup pindah ke ikon fokus).
   * Klik 2× di latar kosong: bikin node baru tepat di titik klik (T-073). Chat tidak bisa
   * lahir tanpa induk, jadi klik 2× di atas kartu chat tidak melakukan apa-apa.
   */
  const saatKlikDua = (e: MouseEvent<HTMLDivElement>): void => {
    const t = e.target as HTMLElement
    if (t.closest('.kan-legend, .kan-ctl, .kan-kosong-isi, .kan-aksi-pilih')) return
    if (t.closest('.kan-rz')) return
    const el = t.closest<HTMLElement>('.kan-node.kan-grup')
    if (el) {
      if (t.closest('.kan-tog, .kan-chip-beres, .kan-aksi-kartu, .kan-more, .kan-mini, .kan-edit'))
        return
      const id = Number(el.dataset.nodeId)
      if (Number.isFinite(id)) void tambahNode(id, 'chat')
      return
    }
    // Klik 2× nama chat: ganti nama di kartu (T-098).
    const namaChat = t.closest<HTMLElement>('.kan-node.kan-chat')
    if (namaChat && t.closest('.kan-nama')) {
      const id = Number(namaChat.dataset.nodeId)
      if (Number.isFinite(id)) {
        setTerpilihId(id)
        setEdit({ id, baru: false })
      }
      return
    }
    if (t.closest('.kan-node, .kan-edit, .kan-petunjuk')) return
    const r = elLayar.current?.getBoundingClientRect()
    if (!r) return
    // Di dalam grup: node baru jadi isinya. Di tampilan "Semua": jadi akar baru.
    void tambahNode(
      kartuTampil?.node.id ?? null,
      'grup',
      titikDunia(kameraRef.current, e.clientX - r.left, e.clientY - r.top)
    )
  }
  /** Klik di latar kosong melepas pilihan. */
  const saatKlik = (e: MouseEvent<HTMLDivElement>): void => {
    const t = e.target as HTMLElement
    if (t === e.currentTarget || t.classList.contains('kan-dunia')) {
      setTerpilihId(null)
      if (!e.ctrlKey && !e.metaKey) setDipilih(new Set())
    }
  }
  /** Klik yang menyusul seret node tidak boleh membuka panel dsb. */
  const telanKlikSetelahSeret = (e: MouseEvent<HTMLDivElement>): void => {
    if (!baruSeretNode.current) return
    baruSeretNode.current = false
    e.stopPropagation()
  }

  const kelola: KelolaKartu = useMemo(
    () => ({
      terpilihId,
      dipilih,
      edit,
      onPilih: (id, tambah) => {
        if (!tambah) {
          setDipilih(new Set())
          setTerpilihId(id)
          return
        }
        // Ctrl+klik: pilih banyak. Chat yang sedang terbuka ikut dihitung lalu panelnya ditutup.
        setDipilih((lama) => {
          const baru = new Set(lama)
          if (terpilihId !== null) baru.add(terpilihId)
          if (baru.has(id)) baru.delete(id)
          else baru.add(id)
          return baru
        })
        setTerpilihId(null)
        setChatLuar(null)
      },
      onMenu: (id, x, y) => {
        setTerpilihId(id)
        setMenu({ id, x, y })
      },
      onTambah: (indukId, jenis) => void tambahNode(indukId, jenis),
      onFokus: (id) => masukGrup(id),
      onBeres: (id) => void tandaiBeres([id]),
      onHapus: (id) => {
        setTerpilihId(id)
        setDialog({ jenis: 'hapus', id })
      },
      onSimpanNama: (id, teks) => void simpanNama(id, teks),
      onBatalNama: (id) => void batalNama(id),
      folderHilang,
      onFolder: (id) => {
        setTerpilihId(id)
        setDialog({ jenis: 'folder', id })
      }
    }),
    [
      terpilihId,
      dipilih,
      edit,
      tambahNode,
      simpanNama,
      batalNama,
      folderHilang,
      tandaiBeres,
      masukGrup
    ]
  )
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
                draf={draf}
                punyaDraf={punyaDraf}
                onBukaDaftar={bukaDaftar}
                onLipat={lipatGrup}
                kelola={kelola}
              />
            ) : null
          })}
        </>
      ),
    [tata, kartuPerId, draf, punyaDraf, bukaDaftar, lipatGrup, kelola]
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

  /** Jalur grup di atas sebuah node, dipakai kepala panel chat. */
  const jalurNode = (node: Node): string => {
    const nama: string[] = []
    const per = new Map(nodeSemua?.map((n) => [n.id, n]))
    for (let i = node.parent_id; i !== null;) {
      const n = per.get(i)
      if (!n) break
      nama.unshift(`${n.ikon ?? '📁'} ${n.nama}`)
      i = n.parent_id
    }
    return nama.join(' › ')
  }

  /** Buka chat dari baris panel daftar; chat arsip tidak ada di pohon, jadi diambil dari DB (T-062). */
  const bukaChat = useCallback(
    async (nodeId: number): Promise<void> => {
      try {
        const node =
          semuaRef.current.find((n) => n.id === nodeId) ??
          (await window.fungu.node.ambil(nodeId)) ??
          null
        if (!node || node.jenis !== 'chat') return
        setPanel(null)
        setChatLuar(node.diarsip ? node : null)
        setTerpilihId(node.id)
      } catch (err) {
        galat('Gagal membuka chat', err)
      }
    },
    [galat]
  )
  /** Buka hasil pencarian: chat membuka panelnya, grup dimasuki di kanvas (T-052). */
  const pilihHasilCari = useCallback(
    (hasil: HasilCari): void => {
      setCariBuka(false)
      if (hasil.jenis === 'chat') void bukaChat(hasil.node_id)
      else masukGrup(hasil.node_id)
    },
    [bukaChat, masukGrup]
  )
  const nodeChat = useMemo(() => {
    if (terpilihId === null) return undefined
    const dariPohon = nodeSemua?.find((n) => n.id === terpilihId && n.jenis === 'chat')
    if (dariPohon) return dariPohon
    return chatLuar && chatLuar.id === terpilihId ? chatLuar : undefined
  }, [nodeSemua, terpilihId, chatLuar])
  const tutupChat = useCallback((): void => {
    setTerpilihId(null)
    setChatLuar(null)
  }, [])
  /** Folder kerja efektif chat terbuka (milik sendiri atau warisan grup): batas tautan berkas (T-082). */
  const folderKerjaChat = useMemo((): string | null => {
    if (!nodeChat) return null
    const peta = new Map((nodeSemua ?? []).map((n) => [n.id, n]))
    return cariFolder(nodeChat, peta)?.path ?? null
  }, [nodeChat, nodeSemua])

  // Klik notifikasi: buka chat-nya di panel kanan (T-065).
  useEffect(() => window.fungu.chat.dengarkanBuka((id) => void bukaChat(id)), [bukaChat])
  // Beri tahu main chat mana yang terbuka, supaya notifikasi untuk chat itu tidak mengganggu.
  useEffect(() => {
    window.fungu.chat.laporkanTerbuka(nodeChat?.id ?? null)
  }, [nodeChat?.id])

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
        onClick={saatKlik}
        onDoubleClick={saatKlikDua}
        style={{
          ...gayaTitik(kamera),
          ...(kursorUkuran ? { cursor: kursorUkuran } : null)
        }}
      >
        {nodeSemua === null ? null : kosong ? (
          <div className="kan-kosong">
            <div className="kan-kosong-isi">
              <span className="kan-kosong-tanda">{adaSaringan ? '🔍' : '🍄'}</span>
              <h2>{adaSaringan ? 'Tidak ada yang cocok' : 'Kanvas masih kosong'}</h2>
              <p>
                {adaSaringan
                  ? 'Saringan sedang menyembunyikan semua node. Matikan saringannya untuk melihat lagi.'
                  : 'Mulai dengan bikin grup pertama, misalnya “Kerjaan Kantor”.'}
                <br />
              </p>
              {adaSaringan ? (
                <button
                  type="button"
                  className="kan-mulai"
                  onClick={() => setSaring(SARINGAN_AWAL)}
                >
                  Tampilkan semua
                </button>
              ) : (
                <button
                  type="button"
                  className="kan-mulai"
                  onClick={() => void tambahNode(null, 'grup')}
                >
                  ＋ 📁 Grup pertama
                </button>
              )}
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
              {dipilih.size >= 2 && (
                <KotakPilih
                  kamera={kamera}
                  kotak={[...dipilih].flatMap((id) => tata.kotak.get(id) ?? [])}
                  jumlah={dipilih.size}
                  adaGrup={[...dipilih].some((id) => kartuPerId.get(id)?.node.jenis === 'grup')}
                  adaChatBisaBeres={[...dipilih].some(
                    (id) =>
                      kartuPerId.get(id)?.node.jenis === 'chat' &&
                      sesiSemua.some((x) => x.node_id === id)
                  )}
                  onAksi={(a) => void aksiPilihan(a)}
                />
              )}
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
        {/* Bar atas: selalu ada, termasuk saat kanvas masih kosong (T-040, T-089). */}
        <BarAtas
          jejak={jejak}
          onMasuk={masukGrup}
          saring={saring}
          onSaring={setSaring}
          butuhKamu={butuhKamu}
          onCari={() => setCariBuka(true)}
          adaGeser={adaGeser}
          onRapikan={() => void rapikanSemua()}
          pemakaian={pemakaian}
          onSumberAi={() => setPengaturan(true)}
        />
      </div>
      <aside className={`kan-panel${nodeChat || panel?.buka ? ' buka' : ''}`}>
        {nodeChat ? (
          <PanelChat
            key={nodeChat.id}
            node={nodeChat}
            jalur={jalurNode(nodeChat)}
            folderKerja={folderKerjaChat}
            pemakaian={pemakaian?.perNode[nodeChat.id] ?? null}
            onTutup={tutupChat}
            fokusAwal={chatBaruId === nodeChat.id}
            onGantiNama={() => setEdit({ id: nodeChat.id, baru: false })}
          />
        ) : (
          panel &&
          grupPanel && (
            <PanelDaftarChat
              key={panel.grupId}
              grup={grupPanel}
              jalurGrup={jalurPanel()}
              tabAwal={panel.tab}
              onTutup={tutupDaftar}
              onBuka={(id) => void bukaChat(id)}
              onPulih={() => void muatUlang()}
            />
          )
        )}
      </aside>
      {menu && nodeMenu && (
        <MenuNode
          node={nodeMenu}
          x={menu.x}
          y={menu.y}
          folderSekarang={
            nodeSemua
              ? (() => {
                  const f = cariFolder(nodeMenu, new Map(nodeSemua.map((n) => [n.id, n])))
                  return f ? namaFolder(f.path) : null
                })()
              : null
          }
          folderKunci={
            nodeMenu.jenis === 'chat' &&
            sesiSemua.some((s) => s.node_id === nodeMenu.id) &&
            !!nodeSemua &&
            cariFolder(nodeMenu, new Map(nodeSemua.map((n) => [n.id, n]))) !== null
          }
          onPilih={(aksi) => jalankanAksi(menu.id, aksi)}
          onTutup={tutupMenu}
        />
      )}
      {dialog?.jenis === 'pindah' && nodeDialog && (
        <DialogPindah
          node={nodeDialog}
          ids={dialog.ids}
          semua={nodeSemua ?? []}
          onPindah={(tujuan) => void pindahkanBanyak(dialog.ids ?? [nodeDialog.id], tujuan)}
          onTutup={() => setDialog(null)}
        />
      )}
      {dialog?.jenis === 'folder' && nodeDialog && nodeSemua && (
        <DialogFolder
          node={nodeDialog}
          semua={nodeSemua}
          warisan={(() => {
            const f = cariFolder(
              { ...nodeDialog, folder_kerja: null },
              new Map(nodeSemua.map((n) => [n.id, n]))
            )
            return f ? { path: f.path, nama: f.asalNama ?? '' } : null
          })()}
          hilang={!!nodeDialog.folder_kerja && folderHilang.has(nodeDialog.folder_kerja)}
          onSimpan={(path) => void simpanFolder(dialog.ids ?? [nodeDialog.id], path)}
          onTutup={() => setDialog(null)}
          baru={
            dialog.baru
              ? {
                  onSimpan: (nama, path) => void simpanNodeBaru(nodeDialog, nama, path),
                  onBatal: () => void batalkanNodeBaru(nodeDialog.id)
                }
              : undefined
          }
        />
      )}
      {dialog?.jenis === 'hapus' && nodeDialog && (
        <DialogHapus
          node={nodeDialog}
          banyak={
            dialog.ids && dialog.ids.length > 1
              ? {
                  jumlah: dialog.ids.length,
                  chat: dialog.ids.reduce((j, id) => j + hitungIsiChat(nodeSemua ?? [], id), 0)
                }
              : undefined
          }
          semua={nodeSemua ?? []}
          onHapus={() => void hapusBanyak(dialog.ids ?? [nodeDialog.id])}
          onArsipSaja={() => {
            setDialog(null)
            if (dialog.ids && dialog.ids.length > 1) {
              void aksiPilihan('arsip')
            } else void arsipkanNode(nodeDialog.id)
          }}
          onTutup={() => setDialog(null)}
        />
      )}
      {toast && <ToastUrungkan isi={toast} onTutup={tutupToast} />}
      {cariBuka && <PaletCari onPilih={pilihHasilCari} onTutup={() => setCariBuka(false)} />}
      {pengaturan && <PanelPengaturan onTutup={() => setPengaturan(false)} />}
    </div>
  )
}
